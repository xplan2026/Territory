/**
 * PostgreSQL 存储层 — 生产主存储（仅 localhost:5432 同机）
 * 5 表：contacts / conversations / messages / geo_ops / orders
 * 表结构定稿见 docs/standard/ambassador-agent设计方案(定稿).md 第七节
 */
import pg from 'pg';

const SCHEMA = `
CREATE TABLE IF NOT EXISTS contacts (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  entity_type TEXT DEFAULT 'human',
  identity TEXT DEFAULT '',
  handles TEXT DEFAULT '[]',
  relationship TEXT DEFAULT 'unknown',
  summary TEXT DEFAULT '',
  notes TEXT DEFAULT '',
  tags TEXT DEFAULT '[]',
  first_seen_at TIMESTAMPTZ,
  last_contact_at TIMESTAMPTZ,
  interaction_count INTEGER DEFAULT 0,
  status TEXT DEFAULT 'active'
);

CREATE TABLE IF NOT EXISTS conversations (
  id TEXT PRIMARY KEY,
  external_id TEXT DEFAULT '',
  contact_id TEXT REFERENCES contacts(id),
  channel TEXT NOT NULL DEFAULT 'a2a',
  intent TEXT DEFAULT 'unknown',
  status TEXT DEFAULT 'open',
  is_friend BOOLEAN DEFAULT false,
  order_id TEXT,
  summary TEXT DEFAULT '',
  message_count INTEGER DEFAULT 0,
  llm_fail_count INTEGER DEFAULT 0,
  tags TEXT DEFAULT '[]',
  first_ts TIMESTAMPTZ DEFAULT now(),
  last_ts TIMESTAMPTZ DEFAULT now(),
  closed_ts TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS messages (
  id TEXT PRIMARY KEY,
  conversation_id TEXT NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
  direction TEXT NOT NULL CHECK (direction IN ('in','out')),
  content TEXT NOT NULL,
  source TEXT DEFAULT '',
  llm_success BOOLEAN,
  raw_payload TEXT DEFAULT '',
  ts TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE IF NOT EXISTS geo_ops (
  id TEXT PRIMARY KEY,
  ts TIMESTAMPTZ DEFAULT now(),
  action TEXT NOT NULL,
  target TEXT DEFAULT '',
  topic TEXT DEFAULT '',
  content TEXT DEFAULT '',
  result TEXT DEFAULT '',
  contact_id TEXT REFERENCES contacts(id),
  status TEXT DEFAULT 'done'
);

CREATE TABLE IF NOT EXISTS orders (
  id TEXT PRIMARY KEY,
  conversation_id TEXT REFERENCES conversations(id),
  contact_id TEXT REFERENCES contacts(id),
  customer_name TEXT NOT NULL,
  contact TEXT DEFAULT '',
  project_type TEXT NOT NULL,
  description TEXT DEFAULT '',
  budget TEXT DEFAULT '',
  expected_at TEXT DEFAULT '',
  price_quote TEXT DEFAULT '',
  status TEXT DEFAULT 'new',
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_conv_status ON conversations(status);
CREATE INDEX IF NOT EXISTS idx_conv_intent ON conversations(intent);
CREATE INDEX IF NOT EXISTS idx_conv_last_ts ON conversations(last_ts DESC);
CREATE INDEX IF NOT EXISTS idx_msg_conv ON messages(conversation_id, ts);
CREATE INDEX IF NOT EXISTS idx_msg_llm_fail ON messages(llm_success) WHERE llm_success = false;
CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(status);
CREATE INDEX IF NOT EXISTS idx_geo_target ON geo_ops(target, ts DESC);
`;

function genId(prefix) {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export class PgStore {
  constructor(connectionString) {
    this.pool = new pg.Pool({
      connectionString,
      max: 10,
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: 5000,
    });
    this.pool.on('error', err => console.error('[pg] idle client error', err.message));
  }

  async init() {
    await this.pool.query(SCHEMA);
  }

  async ping() {
    const r = await this.pool.query('SELECT 1 AS ok');
    return r.rows[0].ok === 1;
  }

  async reset() {
    await this.pool.query(
      'TRUNCATE contacts, conversations, messages, geo_ops, orders RESTART IDENTITY CASCADE'
    );
  }

  async close() {
    await this.pool.end();
  }

  // ---------- contacts ----------
  async upsertContactByIdentity(identity, data) {
    if (!identity) return null;
    const existing = await this.getContactByIdentity(identity);
    if (existing) {
      return this.updateContact(existing.id, { ...data, identity });
    }
    const id = genId('ct');
    const now = new Date().toISOString();
    await this.pool.query(
      `INSERT INTO contacts (id, name, entity_type, identity, handles, relationship, summary, notes, tags, first_seen_at, last_contact_at, interaction_count, status)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,0,$12)`,
      [
        id, data.name || 'unknown', data.entity_type || 'human', identity,
        data.handles || '[]', data.relationship || 'unknown', data.summary || '',
        data.notes || '', data.tags || '[]', now, now, data.status || 'active',
      ]
    );
    return this.getContact(id);
  }

  async getContact(id) {
    const r = await this.pool.query('SELECT * FROM contacts WHERE id = $1', [id]);
    return r.rows[0] || null;
  }

  async getContactByIdentity(identity) {
    if (!identity) return null;
    const r = await this.pool.query('SELECT * FROM contacts WHERE identity = $1', [identity]);
    return r.rows[0] || null;
  }

  async listContacts(filter = {}) {
    const where = [];
    const params = [];
    if (filter.relationship) { params.push(filter.relationship); where.push(`relationship = $${params.length}`); }
    if (filter.entity_type) { params.push(filter.entity_type); where.push(`entity_type = $${params.length}`); }
    const sql = `SELECT * FROM contacts ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY last_contact_at DESC`;
    const r = await this.pool.query(sql, params);
    return r.rows;
  }

  async updateContact(id, patch) {
    const keys = Object.keys(patch).filter(k => patch[k] !== undefined);
    if (!keys.length) return this.getContact(id);
    const sets = keys.map((k, i) => `${k} = $${i + 1}`);
    const vals = keys.map(k => patch[k]);
    vals.push(id);
    await this.pool.query(`UPDATE contacts SET ${sets.join(', ')} WHERE id = $${vals.length}`, vals);
    return this.getContact(id);
  }

  async touchContact(id) {
    await this.pool.query(
      `UPDATE contacts SET last_contact_at = now(), interaction_count = interaction_count + 1 WHERE id = $1`,
      [id]
    );
    return this.getContact(id);
  }

  // ---------- conversations ----------
  async createConversation(data) {
    const id = genId('cv');
    await this.pool.query(
      `INSERT INTO conversations (id, external_id, contact_id, channel, intent, status, is_friend, order_id, summary, message_count, llm_fail_count, tags, first_ts, last_ts, closed_ts)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,0,0,$10,now(),now(),$11)`,
      [
        id, data.external_id || '', data.contact_id || null, data.channel || 'a2a',
        data.intent || 'unknown', data.status || 'open', !!data.is_friend,
        data.order_id || null, data.summary || '', data.tags || '[]', data.closed_ts || null,
      ]
    );
    return this.getConversation(id);
  }

  async findOpenConversation(contactId, withinMs) {
    if (!contactId) return null;
    const cutoff = new Date(Date.now() - (withinMs || 3 * 60 * 1000));
    const r = await this.pool.query(
      `SELECT * FROM conversations WHERE contact_id = $1 AND status = 'open' AND last_ts >= $2 ORDER BY last_ts DESC LIMIT 1`,
      [contactId, cutoff]
    );
    return r.rows[0] || null;
  }

  async getConversation(id) {
    const r = await this.pool.query('SELECT * FROM conversations WHERE id = $1', [id]);
    return r.rows[0] || null;
  }

  async listConversations(filter = {}) {
    const where = [];
    const params = [];
    if (filter.status) { params.push(filter.status); where.push(`status = $${params.length}`); }
    if (filter.intent) { params.push(filter.intent); where.push(`intent = $${params.length}`); }
    const sql = `SELECT * FROM conversations ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY last_ts DESC LIMIT 200`;
    const r = await this.pool.query(sql, params);
    return r.rows;
  }

  async updateConversation(id, patch) {
    const keys = Object.keys(patch).filter(k => patch[k] !== undefined);
    if (!keys.length) return this.getConversation(id);
    const sets = keys.map((k, i) => `${k} = $${i + 1}`);
    const vals = keys.map(k => patch[k]);
    vals.push(id);
    await this.pool.query(`UPDATE conversations SET ${sets.join(', ')}, last_ts = now() WHERE id = $${vals.length}`, vals);
    return this.getConversation(id);
  }

  async closeConversation(id, summary) {
    await this.pool.query(
      `UPDATE conversations SET status = 'closed', closed_ts = now(), summary = COALESCE($2, summary) WHERE id = $1`,
      [id, summary || null]
    );
    return this.getConversation(id);
  }

  // ---------- messages ----------
  async addMessage(data) {
    const id = genId('msg');
    await this.pool.query(
      `INSERT INTO messages (id, conversation_id, direction, content, source, llm_success, raw_payload, ts)
       VALUES ($1,$2,$3,$4,$5,$6,$7,now())`,
      [id, data.conversation_id, data.direction, data.content, data.source || '', data.llm_success ?? null, data.raw_payload || '']
    );
    // 同步会话计数
    await this.pool.query(
      `UPDATE conversations SET
         message_count = message_count + 1,
         llm_fail_count = llm_fail_count + CASE WHEN $2::boolean IS TRUE THEN 1 ELSE 0 END,
         last_ts = now()
       WHERE id = $1`,
      [data.conversation_id, data.direction === 'in' && data.llm_success === false]
    );
    const r = await this.pool.query('SELECT * FROM messages WHERE id = $1', [id]);
    return r.rows[0];
  }

  async listMessages(convId) {
    const r = await this.pool.query(
      'SELECT * FROM messages WHERE conversation_id = $1 ORDER BY ts ASC',
      [convId]
    );
    return r.rows;
  }

  async countFailures() {
    const r = await this.pool.query(
      `SELECT COUNT(*)::int AS n FROM messages WHERE direction = 'in' AND llm_success = false`
    );
    return r.rows[0].n;
  }

  async listRecentMessages(limit = 50) {
    const r = await this.pool.query(
      'SELECT * FROM messages ORDER BY ts DESC LIMIT $1',
      [limit]
    );
    return r.rows;
  }

  // ---------- geo_ops ----------
  async addGeoOp(data) {
    const id = genId('geo');
    await this.pool.query(
      `INSERT INTO geo_ops (id, ts, action, target, topic, content, result, contact_id, status)
       VALUES ($1, now(), $2, $3, $4, $5, $6, $7, $8)`,
      [id, data.action, data.target || '', data.topic || '', data.content || '', data.result || '', data.contact_id || null, data.status || 'done']
    );
    const r = await this.pool.query('SELECT * FROM geo_ops WHERE id = $1', [id]);
    return r.rows[0];
  }

  async listGeoOps(limit = 100) {
    const r = await this.pool.query('SELECT * FROM geo_ops ORDER BY ts DESC LIMIT $1', [limit]);
    return r.rows;
  }

  // ---------- orders ----------
  async createOrder(data) {
    const id = genId('ord');
    await this.pool.query(
      `INSERT INTO orders (id, conversation_id, contact_id, customer_name, contact, project_type, description, budget, expected_at, price_quote, status, created_at, updated_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,'new',now(),now())`,
      [
        id, data.conversation_id || null, data.contact_id || null, data.customer_name,
        data.contact || '', data.project_type, data.description || '',
        data.budget || '', data.expected_at || '', data.price_quote || '',
      ]
    );
    return this.getOrder(id);
  }

  async getOrder(id) {
    const r = await this.pool.query('SELECT * FROM orders WHERE id = $1', [id]);
    return r.rows[0] || null;
  }

  async listOrders(limit = 100) {
    const r = await this.pool.query('SELECT * FROM orders ORDER BY created_at DESC LIMIT $1', [limit]);
    return r.rows;
  }

  async updateOrder(id, patch) {
    const keys = Object.keys(patch).filter(k => patch[k] !== undefined);
    if (!keys.length) return this.getOrder(id);
    const sets = keys.map((k, i) => `${k} = $${i + 1}`);
    const vals = keys.map(k => patch[k]);
    vals.push(id);
    await this.pool.query(`UPDATE orders SET ${sets.join(', ')}, updated_at = now() WHERE id = $${vals.length}`, vals);
    return this.getOrder(id);
  }

  // ---------- 清理 ----------
  async cleanupExpired(retentionDays, now = new Date()) {
    const cutoff = now.toISOString();
    // 受保护会话（有订单关联）
    const protR = await this.pool.query(
      `SELECT DISTINCT conversation_id FROM orders WHERE conversation_id IS NOT NULL`
    );
    const protectedConvIds = protR.rows.map(r => r.conversation_id);

    // conversations：清理 closed + 超期 + 无订单
    const removedConvs = await this.pool.query(
      `DELETE FROM conversations
       WHERE status = 'closed' AND closed_ts < now() - make_interval(days => $1)
         AND NOT (id = ANY($2::text[]))`,
      [retentionDays, protectedConvIds]
    );

    // messages：清理超期且不属于受保护会话的
    const removedMsgs = await this.pool.query(
      `DELETE FROM messages
       WHERE ts < now() - make_interval(days => $1)
         AND NOT (conversation_id = ANY($2::text[]))`,
      [retentionDays, protectedConvIds]
    );

    return { removedConvs: removedConvs.rowCount, removedMsgs: removedMsgs.rowCount };
  }
}
