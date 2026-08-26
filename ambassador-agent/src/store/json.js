/**
 * JSON 文件存储层 — 本地开发回退（无 DATABASE_URL 时使用）
 * 模拟 PG 5 表（contacts/conversations/messages/geo_ops/orders）
 * 仅用于本地开发与测试，非生产降级。
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

function genId(prefix) {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export class JsonStore {
  constructor(dir) {
    this.dir = dir || path.resolve(__dirname, '../../../data/Ambassador-data');
    fs.mkdirSync(this.dir, { recursive: true });
    this.files = {
      contacts: 'contacts.json',
      conversations: 'conversations.json',
      messages: 'messages.json',
      geo_ops: 'geo_ops.json',
      orders: 'orders.json',
    };
    for (const key of Object.keys(this.files)) {
      const fp = this._file(key);
      if (!fs.existsSync(fp)) fs.writeFileSync(fp, '[]', 'utf8');
    }
  }

  _file(key) {
    return path.join(this.dir, this.files[key]);
  }

  _read(key) {
    try {
      return JSON.parse(fs.readFileSync(this._file(key), 'utf8') || '[]');
    } catch {
      return [];
    }
  }

  _write(key, rows) {
    fs.writeFileSync(this._file(key), JSON.stringify(rows, null, 2), 'utf8');
  }

  async init() {
    // JSON 模式无需建表
    return true;
  }

  async ping() {
    return true;
  }

  async reset() {
    for (const key of Object.keys(this.files)) {
      this._write(key, []);
    }
  }

  async close() {
    // JSON 模式无需释放连接
    return true;
  }

  // ---------- contacts ----------
  async upsertContactByIdentity(identity, data) {
    const rows = this._read('contacts');
    let c = rows.find(r => r.identity === identity);
    const now = new Date().toISOString();
    if (c) {
      Object.assign(c, data, { id: c.id });
    } else {
      c = {
        id: genId('ct'),
        name: data.name || 'unknown',
        entity_type: data.entity_type || 'human',
        identity: identity || '',
        handles: data.handles || '[]',
        relationship: data.relationship || 'unknown',
        summary: data.summary || '',
        notes: data.notes || '',
        tags: data.tags || '[]',
        first_seen_at: now,
        last_contact_at: now,
        interaction_count: 0,
        status: 'active',
        ...data,
        id: genId('ct'),
      };
      rows.push(c);
    }
    this._write('contacts', rows);
    return c;
  }

  async getContact(id) {
    return this._read('contacts').find(r => r.id === id) || null;
  }

  async getContactByIdentity(identity) {
    if (!identity) return null;
    return this._read('contacts').find(r => r.identity === identity) || null;
  }

  async listContacts(filter = {}) {
    let rows = this._read('contacts');
    if (filter.relationship) rows = rows.filter(r => r.relationship === filter.relationship);
    if (filter.entity_type) rows = rows.filter(r => r.entity_type === filter.entity_type);
    return rows;
  }

  async updateContact(id, patch) {
    const rows = this._read('contacts');
    const c = rows.find(r => r.id === id);
    if (!c) return null;
    Object.assign(c, patch);
    this._write('contacts', rows);
    return c;
  }

  async touchContact(id) {
    const rows = this._read('contacts');
    const c = rows.find(r => r.id === id);
    if (!c) return null;
    c.last_contact_at = new Date().toISOString();
    c.interaction_count = (c.interaction_count || 0) + 1;
    this._write('contacts', rows);
    return c;
  }

  // ---------- conversations ----------
  async createConversation(data) {
    const rows = this._read('conversations');
    const now = new Date().toISOString();
    const c = {
      id: genId('cv'),
      external_id: data.external_id || '',
      contact_id: data.contact_id || null,
      channel: data.channel || 'a2a',
      intent: data.intent || 'unknown',
      status: 'open',
      is_friend: !!data.is_friend,
      order_id: data.order_id || null,
      summary: '',
      message_count: 0,
      llm_fail_count: 0,
      tags: '[]',
      first_ts: now,
      last_ts: now,
      closed_ts: null,
      ...data,
      id: genId('cv'),
      first_ts: data.first_ts || now,
      last_ts: now,
      status: data.status || 'open',
    };
    rows.push(c);
    this._write('conversations', rows);
    return c;
  }

  async findOpenConversation(contactId, withinMs) {
    const rows = this._read('conversations');
    const cutoff = Date.now() - (withinMs || 3 * 60 * 1000);
    const open = rows.find(
      r => r.contact_id === contactId && r.status === 'open' && new Date(r.last_ts).getTime() >= cutoff
    );
    return open || null;
  }

  async getConversation(id) {
    return this._read('conversations').find(r => r.id === id) || null;
  }

  async listConversations(filter = {}) {
    let rows = this._read('conversations');
    if (filter.status) rows = rows.filter(r => r.status === filter.status);
    if (filter.intent) rows = rows.filter(r => r.intent === filter.intent);
    rows.sort((a, b) => new Date(b.last_ts) - new Date(a.last_ts));
    return rows;
  }

  async updateConversation(id, patch) {
    const rows = this._read('conversations');
    const c = rows.find(r => r.id === id);
    if (!c) return null;
    Object.assign(c, patch, { last_ts: new Date().toISOString() });
    this._write('conversations', rows);
    return c;
  }

  async closeConversation(id, summary) {
    const rows = this._read('conversations');
    const c = rows.find(r => r.id === id);
    if (!c) return null;
    c.status = 'closed';
    c.closed_ts = new Date().toISOString();
    if (summary) c.summary = summary;
    this._write('conversations', rows);
    return c;
  }

  // ---------- messages ----------
  async addMessage(data) {
    const rows = this._read('messages');
    const m = {
      id: genId('msg'),
      conversation_id: data.conversation_id,
      direction: data.direction,
      content: data.content,
      source: data.source || '',
      llm_success: data.llm_success ?? null,
      raw_payload: data.raw_payload || '',
      ts: new Date().toISOString(),
    };
    rows.push(m);
    this._write('messages', rows);

    // 同步会话计数
    const convs = this._read('conversations');
    const conv = convs.find(r => r.id === data.conversation_id);
    if (conv) {
      conv.message_count = (conv.message_count || 0) + 1;
      if (data.direction === 'in' && data.llm_success === false) {
        conv.llm_fail_count = (conv.llm_fail_count || 0) + 1;
      }
      conv.last_ts = m.ts;
      this._write('conversations', convs);
    }
    return m;
  }

  async listMessages(convId) {
    const rows = this._read('messages')
      .filter(r => r.conversation_id === convId)
      .sort((a, b) => new Date(a.ts) - new Date(b.ts));
    return rows;
  }

  async countFailures() {
    return this._read('messages').filter(r => r.direction === 'in' && r.llm_success === false).length;
  }

  async listRecentMessages(limit = 50) {
    return this._read('messages')
      .sort((a, b) => new Date(b.ts) - new Date(a.ts))
      .slice(0, limit);
  }

  // ---------- geo_ops ----------
  async addGeoOp(data) {
    const rows = this._read('geo_ops');
    const g = {
      id: genId('geo'),
      ts: new Date().toISOString(),
      action: data.action,
      target: data.target || '',
      topic: data.topic || '',
      content: data.content || '',
      result: data.result || '',
      contact_id: data.contact_id || null,
      status: data.status || 'done',
    };
    rows.push(g);
    this._write('geo_ops', rows);
    return g;
  }

  async listGeoOps(limit = 100) {
    const rows = this._read('geo_ops').sort((a, b) => new Date(b.ts) - new Date(a.ts));
    return limit ? rows.slice(0, limit) : rows;
  }

  // ---------- orders ----------
  async createOrder(data) {
    const rows = this._read('orders');
    const now = new Date().toISOString();
    const o = {
      id: genId('ord'),
      conversation_id: data.conversation_id || null,
      contact_id: data.contact_id || null,
      customer_name: data.customer_name,
      contact: data.contact || '',
      project_type: data.project_type,
      description: data.description || '',
      budget: data.budget || '',
      expected_at: data.expected_at || '',
      price_quote: data.price_quote || '',
      status: 'new',
      created_at: now,
      updated_at: now,
    };
    rows.push(o);
    this._write('orders', rows);
    return o;
  }

  async getOrder(id) {
    return this._read('orders').find(r => r.id === id) || null;
  }

  async listOrders(limit = 100) {
    const rows = this._read('orders').sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
    return limit ? rows.slice(0, limit) : rows;
  }

  async updateOrder(id, patch) {
    const rows = this._read('orders');
    const o = rows.find(r => r.id === id);
    if (!o) return null;
    Object.assign(o, patch, { updated_at: new Date().toISOString() });
    this._write('orders', rows);
    return o;
  }

  // ---------- 清理 ----------
  async cleanupExpired(retentionDays, now = new Date()) {
    const cutoff = new Date(now.getTime() - retentionDays * 24 * 60 * 60 * 1000).toISOString();

    // 找不可清理会话（有订单关联）
    const orders = this._read('orders');
    const protectedConvIds = new Set(orders.map(o => o.conversation_id).filter(Boolean));

    // conversations：清理 closed + 超期 + 无订单
    const convs = this._read('conversations');
    const closedConvIds = new Set(
      convs.filter(c =>
        c.status === 'closed' &&
        c.closed_ts < cutoff &&
        !protectedConvIds.has(c.id)
      ).map(c => c.id)
    );
    const remainingConvs = convs.filter(c => !closedConvIds.has(c.id));
    this._write('conversations', remainingConvs);

    // messages：清理 90 天前且不属于受保护会话的
    const msgs = this._read('messages');
    const remainingMsgs = msgs.filter(
      m => new Date(m.ts) >= cutoff || protectedConvIds.has(m.conversation_id) || !closedConvIds.has(m.conversation_id)
    );
    this._write('messages', remainingMsgs);

    return { removedConvs: convs.length - remainingConvs.length, removedMsgs: msgs.length - remainingMsgs.length };
  }
}
