#!/usr/bin/env node

/**
 * 宣传大使 (Ambassador Agent) — Mirage-Studio 对外 A2A 服务
 *
 * 职责: 面向外网（自媒体平台 + AI 社区）宣传本项目 + 接业务（订单 + 微信通知）。
 * 协议: Google A2A 兼容（JSON-RPC 2.0 over HTTP）
 * 端口: 5757 (默认)，可由 AMBASSADOR_PORT 覆盖（定稿讨论 #6）
 *
 * 端点:
 *   GET  /.well-known/agent.json    — A2A Agent Card (发现机制)
 *   POST /a2a                       — A2A JSON-RPC 入口 (message/send, agent/list, agent/skills)
 *   GET  /health                    — 健康检查
 *   GET  /admin/status              — 管理：服务状态（仅 localhost / token）
 *   GET  /admin/outreach | PUT /admin/outreach — 管理：OUTREACH.md 读写
 *   GET  /admin/conversations       — 管理：会话列表（status/intent 筛选）
 *   GET  /admin/conversations/:id   — 管理：会话详情（含消息）
 *   GET  /admin/conversations/:id/messages — 管理：会话消息
 *   POST /admin/conversations/:id/intent    — 管理：老板修正 intent / status
 *   GET  /admin/orders              — 管理：订单列表
 *   GET  /admin/geo-ops | POST /admin/geo-ops — 管理：GEO 记录
 *   GET  /admin/contacts | POST /admin/contacts — 管理：交流对象档案
 *   GET  /admin/interactions        — 管理：最近交互日志（兼容）
 *   GET  /admin/records | POST /admin/records — 管理：宣传记录（兼容）
 *   POST /admin/test-send           — 管理：测试消息（走完整会话链路）
 *   POST /admin/forward-note        — 管理：微信转发跟进（写联系人 notes + GEO 记录）
 *
 * 应答引擎: 智谱免费模型（默认 glm-4-flash）→ 规则/模板兜底；同次调用输出 {intent, reply}
 * 存储: PostgreSQL 5 表（contacts/conversations/messages/geo_ops/orders）；无 DATABASE_URL 退回 JSON（本地开发）
 * 会话机制: 老朋友识别 / 3 分钟接续 / 结束后摘要提炼 / 90 天清理
 * 知识库: OUTREACH.md（宣传）+ PRICE.md（定价，启动时加载）
 * 微信联动: ① 新访客首条消息 → Coordinator /internal/notify.wechat（推送管理员） ② /admin/forward-note 支持微信「回复」落地跟进记录
 */

import dotenv from 'dotenv';
import express from 'express';
import cors from 'cors';
import fs from 'fs';
import fsp from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';

import { createStore } from './store/index.js';
import { getModel } from './llm.js';
import { handleIncomingMessage, extractIdentity } from './conversation.js';
import { createOrderAndNotify, looksLikeOrder } from './orders.js';
import { startScheduler } from './scheduler.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// ★ 第一个动作：加载项目根目录 .env（唯一信任源，与 Coordinator 一致）
const rootEnvPath = path.join(__dirname, '..', '..', '.env');
dotenv.config({ path: rootEnvPath });

const PORT = process.env.AMBASSADOR_PORT || 5757;
const OUTREACH_PATH = path.join(__dirname, '..', 'OUTREACH.md');
const SOUL_PATH = path.join(__dirname, '..', 'SOUL.md');
const PRICE_PATH = path.join(__dirname, '..', 'PRICE.md');
const RECORDS_PATH = path.join(__dirname, '..', '..', 'data', 'Ambassador-data', 'outreach-records.json');
const RETENTION_DAYS = parseInt(process.env.AMBASSADOR_MSG_RETENTION_DAYS, 10) || 90;
const COORDINATOR_URL = process.env.AMBASSADOR_COORDINATOR_URL || 'http://127.0.0.1:3100';
const LLM_TIMEOUT_MS = 15000;

// Admin 保护：Coordinator 转发时带 X-Ambassador-Admin，否则仅限 localhost
const ADMIN_TOKEN = process.env.AMBASSADOR_ADMIN_TOKEN || '';

// ---- 知识库加载 ----
function loadMarkdown(filePath) {
  try {
    const raw = fs.readFileSync(filePath, 'utf8');
    return raw.replace(/^---[\s\S]*?---/, '').trim(); // 去掉 frontmatter
  } catch {
    return null;
  }
}

function loadOutreach() {
  const body = loadMarkdown(OUTREACH_PATH);
  if (body) return body;
  return 'Mirage-Studio 是一个以长篇连载小说《幻觉》为基石的独立自媒体 IP 工作室，通过多个 AI Agent 协作持续生产跨媒介内容（小说、音乐、MV、族谱）。更多宣传资料正在完善中，请联系工作室获取详情。';
}

const outreach = loadOutreach();
const soul = loadMarkdown(SOUL_PATH);
const price = loadMarkdown(PRICE_PATH);

// ---- 宣传记录（兼容旧接口，独立文件）----
function loadRecords() {
  try {
    return JSON.parse(fs.readFileSync(RECORDS_PATH, 'utf8'));
  } catch {
    return [];
  }
}

async function saveRecords(data) {
  fs.mkdirSync(path.dirname(RECORDS_PATH), { recursive: true });
  await fsp.writeFile(RECORDS_PATH, JSON.stringify(data, null, 2), 'utf8');
}

async function appendRecord(item) {
  const data = loadRecords();
  data.push(item);
  if (data.length > 1000) data.splice(0, data.length - 1000);
  await saveRecords(data);
  return data.length;
}

// ---- Agent Card ----
const AGENT_CARD = {
  name: 'Mirage-Studio 宣传大使',
  description: '面向外网的 AI Agent，负责宣传 Mirage-Studio 独立自媒体 IP 工作室及其长篇连载小说《幻觉》与跨媒介作品（歌曲、MV、族谱），并承接坐地虎平台接业务。',
  url: 'https://a-o-c.cc.cd:5656/ambassador/a2a/',
  version: '0.4.0',
  capabilities: {
    streaming: false,
    pushNotifications: false,
  },
  skills: [
    {
      id: 'intro',
      name: '项目介绍',
      description: '介绍 Mirage-Studio 工作室定位、IP 作品与文化。',
      tags: ['intro', 'mirage-studio', '幻觉'],
    },
    {
      id: 'promotion',
      name: '对外宣传',
      description: '面向自媒体平台与 AI 社区的项目宣传（内容见 OUTREACH.md）。',
      tags: ['promotion', 'social', 'ai-community'],
    },
    {
      id: 'business',
      name: '接业务',
      description: '坐地虎平台框架部署 / 定制生产 Agent / 全案定制 / 维护迭代（定价见 PRICE.md）。',
      tags: ['business', 'price', 'deployment', 'custom-agent'],
    },
  ],
  defaultInputModes: ['text'],
  defaultOutputModes: ['text'],
};

/** 新访客首条消息 → 微信通知（内部消费，推送管理员） */
async function notifyWechatNewVisitor(name, identity, text) {
  const content = `👋 新访客 ${name}（${identity || 'unknown'}）发来消息：「${String(text).slice(0, 80)}」\n工作台「大使 → 会话」可查看并跟进。`;
  const resp = await fetch(`${COORDINATOR_URL}/internal/notify.wechat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ content }),
    signal: AbortSignal.timeout(5000),
  });
  if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
}

// ---- Admin 鉴权 ----
function adminAuth(req, res, next) {
  const provided = req.headers['x-ambassador-admin'];
  if (ADMIN_TOKEN && provided === ADMIN_TOKEN) return next();
  const remote = req.ip || req.socket.remoteAddress;
  if (remote === '127.0.0.1' || remote === '::1' || remote === '::ffff:127.0.0.1') return next();
  return res.status(403).json({ error: 'Admin API accessible only from localhost / with token' });
}

// ---- 应用启动 ----
async function main() {
  const { store, mode } = await createStore(process.env);
  const app = express();
  app.use(cors());
  app.use(express.json());

  // ======== A2A 路由 ========

  // A2A Agent Card（发现机制）
  app.get('/.well-known/agent.json', (req, res) => {
    res.set('Content-Type', 'application/json');
    res.json(AGENT_CARD);
  });

  // A2A JSON-RPC 入口
  app.post('/a2a', async (req, res) => {
    const batch = Array.isArray(req.body) ? req.body : [req.body];
    const results = [];

    for (const rpc of batch) {
      const { id, method, params = {} } = rpc || {};
      try {
        switch (method) {
          case 'agent/list':
            results.push({ id, result: { agents: [AGENT_CARD] } });
            break;

          case 'agent/skills':
            results.push({ id, result: { skills: AGENT_CARD.skills } });
            break;

          case 'message/send': {
            const userText = params.message?.parts?.map(p => p.text).filter(Boolean).join(' ') || '';
            if (!userText.trim()) {
              results.push({ id, error: { code: -32602, message: '消息内容为空' } });
              break;
            }
            const identity = extractIdentity(params);
            const senderName = params.message?.sender?.name || identity || 'unknown';
            const externalId = params.message?.conversationId || '';

            // 完整会话链路（老朋友识别 + 接续 + intent 分类 + 回复）
            const r = await handleIncomingMessage({
              store,
              outreach,
              soul,
              price,
              userText,
              identity,
              senderName,
              externalId,
              rawPayload: JSON.stringify(params.message || {}),
            });

            // 订单检测（intent=order 或文本像下单需求）
            let order = null;
            if (r.intent === 'order' || looksLikeOrder(userText)) {
              const contact = await store.getContact(r.contactId);
              order = await createOrderAndNotify(store, await store.getConversation(r.conversationId), contact, userText, COORDINATOR_URL);
            }

            // 新访客通知：新联系人首条消息 → 微信推送管理员（随身终端）
            if (r.created && !r.isFriend) {
              notifyWechatNewVisitor(senderName, identity, userText).catch((err) =>
                console.warn('[Ambassador] 新访客微信通知失败:', err.message),
              );
            }

            results.push({
              id,
              result: {
                messageId: `amb-${Date.now()}`,
                conversationId: externalId || r.conversationId,
                role: 'agent',
                parts: [{ text: r.reply }],
                contextId: `amb-ctx-${Date.now()}`,
                metadata: {
                  source: r.source,
                  intent: r.intent,
                  isFriend: r.isFriend,
                  orderCreated: !!order,
                  orderId: order?.id || null,
                },
              },
            });
            break;
          }

          default:
            results.push({ id, error: { code: -32601, message: `方法不受支持: ${method}` } });
        }
      } catch (err) {
        results.push({ id, error: { code: -32603, message: `内部错误: ${err.message}` } });
      }
    }

    res.json(Array.isArray(req.body) ? results : results[0]);
  });

  // ======== Admin 路由 ========

  // 服务状态
  app.get('/admin/status', adminAuth, async (req, res) => {
    try {
      const conversations = await store.listConversations();
      const contacts = await store.listContacts();
      const orders = await store.listOrders(1000);
      const geoOps = await store.listGeoOps(1000);
      const failures = await store.countFailures();
      res.json({
        ok: true,
        agent: 'ambassador',
        version: AGENT_CARD.version,
        llm: { enabled: Boolean(process.env.ZHIPU_API_KEY), model: getModel() },
        store: { mode },
        outreachReady: Boolean(outreach),
        priceReady: Boolean(price),
        data: {
          contacts: contacts.length,
          conversations: conversations.length,
          openConversations: conversations.filter(c => c.status === 'open').length,
          orders: orders.length,
          geoOps: geoOps.length,
          llmFailures: failures,
          interactions: (await store.listRecentMessages(999)).length,
          records: loadRecords().length,
        },
      });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  // OUTREACH.md 读写（保留）
  app.get('/admin/outreach', adminAuth, (req, res) => {
    res.json({ content: outreach });
  });

  app.put('/admin/outreach', adminAuth, async (req, res) => {
    const content = req.body?.content;
    if (typeof content !== 'string' || !content.trim()) {
      return res.status(400).json({ error: 'content 不能为空' });
    }
    await fsp.writeFile(OUTREACH_PATH, content, 'utf8');
    res.json({ ok: true, saved: OUTREACH_PATH });
  });

  // 会话列表（status / intent 筛选）
  app.get('/admin/conversations', adminAuth, async (req, res) => {
    const { status, intent } = req.query;
    const conversations = await store.listConversations({ status, intent });
    // 联查联系人名
    const items = [];
    for (const c of conversations) {
      const contact = c.contact_id ? await store.getContact(c.contact_id) : null;
      items.push({ ...c, contact_name: contact?.name || '', contact_identity: contact?.identity || '' });
    }
    res.json({ total: items.length, items });
  });

  // 会话详情（含消息）
  app.get('/admin/conversations/:id', adminAuth, async (req, res) => {
    const conv = await store.getConversation(req.params.id);
    if (!conv) return res.status(404).json({ error: '会话不存在' });
    const [messages, contact] = await Promise.all([
      store.listMessages(conv.id),
      conv.contact_id ? store.getContact(conv.contact_id) : Promise.resolve(null),
    ]);
    res.json({ conversation: { ...conv, contact_name: contact?.name || '', contact_identity: contact?.identity || '' }, messages });
  });

  // 会话消息
  app.get('/admin/conversations/:id/messages', adminAuth, async (req, res) => {
    const messages = await store.listMessages(req.params.id);
    res.json({ total: messages.length, items: messages });
  });

  // 老板修正 intent / status（LLM 失效保障）
  app.post('/admin/conversations/:id/intent', adminAuth, async (req, res) => {
    const { intent, status } = req.body || {};
    const patch = {};
    if (intent) patch.intent = intent;
    if (status) patch.status = status;
    if (!Object.keys(patch).length) return res.status(400).json({ error: 'intent / status 至少一项' });
    const conv = await store.updateConversation(req.params.id, patch);
    if (!conv) return res.status(404).json({ error: '会话不存在' });
    res.json({ ok: true, conversation: conv });
  });

  // 订单列表
  app.get('/admin/orders', adminAuth, async (req, res) => {
    const orders = await store.listOrders(100);
    res.json({ total: orders.length, items: orders });
  });

  // GEO 记录
  app.get('/admin/geo-ops', adminAuth, async (req, res) => {
    const items = await store.listGeoOps(100);
    res.json({ total: items.length, items });
  });

  app.post('/admin/geo-ops', adminAuth, async (req, res) => {
    const { action, target, topic, content, result, contact_id, status } = req.body || {};
    if (!action) return res.status(400).json({ error: 'action 必填' });
    const item = await store.addGeoOp({ action, target, topic, content, result, contact_id, status });
    res.json({ ok: true, item });
  });

  // 交流对象档案（新结构）
  app.get('/admin/contacts', adminAuth, async (req, res) => {
    const { relationship, entity_type } = req.query;
    const items = await store.listContacts({ relationship, entity_type });
    res.json({ total: items.length, items });
  });

  app.post('/admin/contacts', adminAuth, async (req, res) => {
    const { name, identity, entity_type, handles, relationship, notes, tags } = req.body || {};
    if (!name) return res.status(400).json({ error: 'name 必填' });
    const item = await store.upsertContactByIdentity(identity || name, {
      name,
      entity_type: entity_type || 'human',
      handles: handles || '[]',
      relationship: relationship || 'unknown',
      notes: notes || '',
      tags: tags || '[]',
    });
    res.json({ ok: true, item });
  });

  // 微信转发跟进：管理员通过微信「回复 <联系人> <内容>」→ 写入联系人 notes + GEO 记录
  app.post('/admin/forward-note', adminAuth, async (req, res) => {
    const { identity, name, content } = req.body || {};
    if (!content || !content.trim()) return res.status(400).json({ error: 'content 必填' });
    const ident = identity || name;
    if (!ident) return res.status(400).json({ error: 'identity 或 name 必填' });
    const contact = await store.upsertContactByIdentity(ident, { name: name || ident });
    const note = `[微信转发 ${new Date().toISOString().slice(0, 16)}] ${content.trim()}`;
    const notes = contact.notes ? `${contact.notes}\n${note}` : note;
    const updated = await store.updateContact(contact.id, { notes: notes.slice(0, 2000) });
    await store.addGeoOp({ action: 'forward_note', target: ident, content: note, status: 'done', contact_id: contact.id });
    res.json({ ok: true, contact: updated || contact });
  });

  // 最近交互日志（兼容旧接口：从消息流水聚合）
  app.get('/admin/interactions', adminAuth, async (req, res) => {
    const limit = parseInt(req.query.limit, 10) || 50;
    const messages = await store.listRecentMessages(limit);
    const items = messages.map(m => ({
      ts: m.ts,
      sender: m.direction === 'in' ? '访客' : '大使',
      direction: m.direction,
      message: m.content,
      source: m.source,
      llm_success: m.llm_success,
      conversation_id: m.conversation_id,
    }));
    res.json({ total: messages.length, items });
  });

  // 宣传记录（兼容，独立文件）
  app.get('/admin/records', adminAuth, (req, res) => {
    const limit = parseInt(req.query.limit, 10) || 50;
    const data = loadRecords();
    res.json({ total: data.length, items: data.slice(-limit).reverse() });
  });

  app.post('/admin/records', adminAuth, async (req, res) => {
    const { platform, type, content, result } = req.body || {};
    if (!platform || !type) return res.status(400).json({ error: 'platform / type 必填' });
    const total = await appendRecord({ ts: new Date().toISOString(), platform, type, content: content || '', result: result || '' });
    res.json({ ok: true, total });
  });

  // 测试消息（走完整会话链路，身份 admin-test）
  app.post('/admin/test-send', adminAuth, async (req, res) => {
    const message = req.body?.message;
    if (!message || !message.trim()) return res.status(400).json({ error: 'message 必填' });
    const r = await handleIncomingMessage({
      store,
      outreach,
      soul,
      price,
      userText: message,
      identity: 'admin-test',
      senderName: '管理员测试',
      externalId: 'admin-test',
      rawPayload: '',
    });
    let order = null;
    if (r.intent === 'order' || looksLikeOrder(message)) {
      const contact = await store.getContact(r.contactId);
      order = await createOrderAndNotify(store, await store.getConversation(r.conversationId), contact, message, COORDINATOR_URL);
    }
    res.json({ reply: r.reply, source: r.source, intent: r.intent, conversationId: r.conversationId, orderCreated: !!order });
  });

  // 健康检查
  app.get('/health', (req, res) => {
    res.json({
      status: 'ok',
      agent: 'ambassador',
      version: AGENT_CARD.version,
      llmEnabled: Boolean(process.env.ZHIPU_API_KEY),
      outreachReady: Boolean(outreach),
      priceReady: Boolean(price),
      storeMode: mode,
    });
  });

  // 定时任务：关闭超时会话 + 摘要 + 清理
  const stopScheduler = startScheduler(store, {
    idleMs: 3 * 60 * 1000,
    retentionDays: RETENTION_DAYS,
    intervalMs: 60 * 1000,
  });

  app.listen(PORT, () => {
    console.log(`[Ambassador] 启动成功 → http://0.0.0.0:${PORT}`);
    console.log(`[Ambassador] Agent Card:  /.well-known/agent.json`);
    console.log(`[Ambassador] A2A 入口:    /a2a`);
    console.log(`[Ambassador] Admin API:   /admin/* (localhost/token)`);
    console.log(`[Ambassador] 存储模式:    ${mode === 'pg' ? 'PostgreSQL' : 'JSON (本地开发)'}`);
    console.log(`[Ambassador] 宣传知识库:  ${outreach ? 'OUTREACH.md 已加载' : '未加载（使用默认介绍）'}`);
    console.log(`[Ambassador] 定价知识库:  ${price ? 'PRICE.md 已加载' : '未加载'}`);
    console.log(`[Ambassador] LLM 应答:    ${process.env.ZHIPU_API_KEY ? `已启用 (${getModel()}, 智谱免费)` : '未启用（模板兜底）'}`);
    console.log(`[Ambassador] 会话超时:    3 分钟无新消息自动关闭并提炼摘要`);
    console.log(`[Ambassador] 订单通知:    ${COORDINATOR_URL}/internal/notify.wechat`);
    console.log(`[Ambassador] 消息保留:    ${RETENTION_DAYS} 天`);
  });

  // 优雅退出
  process.on('SIGINT', () => {
    stopScheduler();
    if (store.close) store.close().catch(() => {});
    process.exit(0);
  });
  process.on('SIGTERM', () => {
    stopScheduler();
    if (store.close) store.close().catch(() => {});
    process.exit(0);
  });
}

main().catch(err => {
  console.error('[Ambassador] 启动失败:', err.message);
  process.exit(1);
});
