/**
 * 微信 iLink 通道模块（微信官方 ClawBot 协议）
 *
 * 功能：
 *  - 扫码登录（get_bot_qrcode + 状态轮询）
 *  - 凭据持久化（data/wechat-credentials.json），重启免二次扫码
 *  - 单账号白名单（.env 的 WECHAT_ADMIN_ID，首次扫码后自动写入）
 *  - getUpdates 长轮询收消息 + sendMessage 回复
 *
 * 协议来源：微信官方 ClawBot 文档 + openclaw-weixin 客户端实现（iLink 协议，2026-03）
 *  - 登录：GET  {base}/ilink/bot/get_bot_qrcode?bot_type=3
 *          GET  {base}/ilink/bot/get_qrcode_status?qrcode=xxx
 *  - 消息：POST {base}/ilink/bot/getupdates     body { get_updates_buf, base_info }
 *          POST {base}/ilink/bot/sendmessage    body { msg }
 *  认证头：AuthorizationType: ilink_bot_token + X-WECHAT-UIN（随机）+ Bearer bot_token
 *
 * 安全约束：
 *  - 已绑定（.env 存在 WECHAT_ADMIN_ID）→ 禁止再次扫码，防止他人顶号
 *  - 非管理员微信账号发消息 → 直接忽略，不回复不记录
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

import { parseIntent } from '../intent/parser.js';
import { generateChatReply } from '../intent/reply.js';
import { handleRequest, executeTask } from '../coordinator.js';
import { getAgentCard, listAgents } from '../agents/registry.js';
import { getTask, listTasks, TASK_STATES } from '../state/task-state.js';
import { getProjectIndex, getFamilySummary } from '../intent/knowledge.js';
import { subscribe } from '../notify.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// ---------- 常量 ----------
const DEFAULT_BASE_URL = 'https://ilinkai.weixin.qq.com';
const BOT_TYPE = 3; // iLink 官方硬编码：ClawBot 类型
const CHANNEL_VERSION = '1.0.2'; // getupdates/sendmessage 的 base_info.channel_version
const QRCODE_POLL_MS = 2000; // 扫码状态轮询间隔
const LOOP_RETRY_MS = 500; // getUpdates 长轮询返回后下次调用的间隔
// Ambassador 服务（订单查询等；coordinator 与 ambassador 同机，localhost 免 token）
const AMBASSADOR_URL = process.env.AMBASSADOR_URL || 'http://127.0.0.1:5757';
// 产物公开 URL 前缀（nginx 静态服务，见部署方案）
const PRODUCT_BASE = process.env.PRODUCT_BASE_URL || 'https://a-o-c.cc.cd';
// 项目根 .env（与 src/env.mjs 读取路径一致，channels → src → coordinator-agent → 项目根）
const ENV_PATH = path.resolve(__dirname, '..', '..', '..', '.env');
const CREDENTIALS_PATH = path.resolve(__dirname, '..', '..', 'data', 'wechat-credentials.json');

// ---------- 单例状态 ----------
const state = {
  bound: false, // .env 已配置 WECHAT_ADMIN_ID
  running: false, // 消息循环运行中
  botId: null,
  botToken: null,
  baseUrl: DEFAULT_BASE_URL,
  qrcode: null, // 当前二维码 token
  qrcodeContent: null, // 扫码内容（授权链接，前端渲染二维码）
  qrcodeStatus: null, // wait | scaned | confirmed | expired
  qrcodeTimer: null,
  loopTimer: null,
  updatesBuf: '', // getUpdates 游标
  lastError: null,
};

let credentials = null; // { botToken, botId, userId, baseUrl, updatesBuf }

// ---------- 内部工具 ----------
async function apiPost(url, body, headers = {}) {
  const resp = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...headers },
    body: JSON.stringify(body),
  });
  const data = await resp.json().catch(() => ({}));
  if (!resp.ok) {
    throw new Error(`HTTP ${resp.status}: ${JSON.stringify(data).slice(0, 200)}`);
  }
  return data;
}

async function apiGet(url, headers = {}) {
  const resp = await fetch(url, { method: 'GET', headers });
  const data = await resp.json().catch(() => ({}));
  if (!resp.ok) {
    throw new Error(`HTTP ${resp.status}: ${JSON.stringify(data).slice(0, 200)}`);
  }
  return data;
}

/** 消息接口专用请求头（ilink_bot_token 认证 + 随机 UIN） */
function botHeaders() {
  const uin = Buffer.from(String((Math.random() * 0xffffffff) >>> 0)).toString('base64');
  return {
    AuthorizationType: 'ilink_bot_token',
    'X-WECHAT-UIN': uin,
    Authorization: `Bearer ${state.botToken}`,
  };
}

/** 从 .env 读取管理员微信 ID（单账号白名单） */
function getAdminId() {
  return process.env.WECHAT_ADMIN_ID || null;
}

/** 写入 .env（新增或替换 key），并同步 process.env */
function setEnv(key, value) {
  const raw = fs.existsSync(ENV_PATH) ? fs.readFileSync(ENV_PATH, 'utf8') : '';
  const re = new RegExp(`^${key}=.*$`, 'm');
  const line = `${key}=${value}`;
  const next = re.test(raw) ? raw.replace(re, line) : raw.trimEnd() + '\n' + line + '\n';
  fs.writeFileSync(ENV_PATH, next, { mode: 0o600 });
  process.env[key] = value;
  console.log(`[WeChat] .env 已写入 ${key}`);
}

// ---------- 凭据持久化 ----------
function loadCredentials() {
  if (!fs.existsSync(CREDENTIALS_PATH)) return null;
  try {
    const data = JSON.parse(fs.readFileSync(CREDENTIALS_PATH, 'utf8'));
    if (data.botToken && data.botId) return data;
  } catch (err) {
    console.warn('[WeChat] 凭据文件解析失败，忽略:', err.message);
  }
  return null;
}

function saveCredentials() {
  fs.mkdirSync(path.dirname(CREDENTIALS_PATH), { recursive: true });
  fs.writeFileSync(CREDENTIALS_PATH, JSON.stringify(credentials, null, 2), { mode: 0o600 });
  state.updatesBuf = credentials.updatesBuf || '';
}

// ---------- 扫码登录 ----------
/** 生成登录二维码（仅未绑定状态可用） */
export async function startQrcode() {
  if (getAdminId()) {
    throw new Error('已绑定管理员微信，禁止再次扫码');
  }
  if (state.qrcode && state.qrcodeStatus !== 'expired') {
    return { qrcodeContent: state.qrcodeContent, qrcodeStatus: state.qrcodeStatus };
  }
  // iLink 官方接口：GET /ilink/bot/get_bot_qrcode?bot_type=3
  const data = await apiGet(`${state.baseUrl}/ilink/bot/get_bot_qrcode?bot_type=${BOT_TYPE}`);
  const d = data.data || data;
  if (!d.qrcode) {
    throw new Error('获取二维码失败: ' + JSON.stringify(data).slice(0, 200));
  }
  state.qrcode = d.qrcode; // 轮询 token（同时可作为扫码内容兜底）
  // 扫码内容优先取 qrcode_img_content（授权链接），否则用 qrcode 本身
  state.qrcodeContent = d.qrcode_img_content || d.qrcode;
  state.qrcodeStatus = 'wait';
  state.lastError = null;
  state.qrcodeTimer = setInterval(pollQrcode, QRCODE_POLL_MS);
  return { qrcodeContent: state.qrcodeContent, qrcodeStatus: state.qrcodeStatus };
}

/** 轮询扫码登录状态；confirmed 后自动完成绑定 */
export async function pollQrcode() {
  if (!state.qrcode) return getStatus();
  try {
    // iLink 官方接口：GET /ilink/bot/get_qrcode_status?qrcode=xxx
    const data = await apiGet(
      `${state.baseUrl}/ilink/bot/get_qrcode_status?qrcode=${encodeURIComponent(state.qrcode)}`,
    );
    const d = data.data || data;
    const status = d.status || 'wait';
    state.qrcodeStatus = status;
    if (status === 'confirmed') {
      await onConfirmed(d);
    } else if (status === 'expired') {
      clearQrcode();
      state.lastError = '二维码已过期，请重新获取';
    }
  } catch (err) {
    state.lastError = `扫码状态查询失败: ${err.message}`;
  }
  return getStatus();
}

async function onConfirmed(d) {
  // iLink confirmed 响应字段在顶层：bot_token / ilink_bot_id / ilink_user_id / baseurl
  if (!d.bot_token || !d.ilink_bot_id || !d.ilink_user_id) {
    throw new Error('登录确认响应缺少凭据: ' + JSON.stringify(d).slice(0, 200));
  }
  credentials = {
    botToken: d.bot_token,
    botId: d.ilink_bot_id,
    userId: d.ilink_user_id,
    baseUrl: d.baseurl || DEFAULT_BASE_URL,
    updatesBuf: '',
  };
  // 单账号白名单：首次扫码登录的微信 ID 写入 .env
  setEnv('WECHAT_ADMIN_ID', d.ilink_user_id);
  saveCredentials();

  state.bound = true;
  state.botId = d.ilink_bot_id;
  state.botToken = d.bot_token;
  state.baseUrl = d.baseurl || DEFAULT_BASE_URL;
  state.lastError = null;
  clearQrcode();
  console.log(`[WeChat] 绑定成功，botId=${state.botId}`);
  startMessageLoop();
}

function clearQrcode() {
  if (state.qrcodeTimer) {
    clearInterval(state.qrcodeTimer);
    state.qrcodeTimer = null;
  }
  state.qrcode = null;
  state.qrcodeContent = null;
  state.qrcodeStatus = null;
}

// ---------- 消息循环 ----------
function startMessageLoop() {
  if (state.running) return;
  state.running = true;
  state.loopTimer = setTimeout(loop, 100);
  console.log('[WeChat] 消息循环已启动');
}

async function loop() {
  if (!state.running) return;
  try {
    const data = await apiPost(
      `${state.baseUrl}/ilink/bot/getupdates`,
      { get_updates_buf: state.updatesBuf || '', base_info: { channel_version: CHANNEL_VERSION } },
      botHeaders(),
    );
    if (data.get_updates_buf) {
      state.updatesBuf = data.get_updates_buf;
      credentials = credentials ? { ...credentials, updatesBuf: state.updatesBuf } : credentials;
      saveCredentials();
    }
    const msgs = Array.isArray(data.msgs) ? data.msgs : [];
    for (const msg of msgs) {
      await handleIncoming(msg).catch((err) => {
        console.error('[WeChat] 消息处理失败:', err.message);
      });
    }
  } catch (err) {
    state.lastError = `消息循环错误: ${err.message}`;
    console.error('[WeChat] getUpdates 错误:', err.message);
  }
  state.loopTimer = setTimeout(loop, LOOP_RETRY_MS);
}

/** 处理收到的单条消息（白名单过滤 + 文本提取 + 异步回复） */
async function handleIncoming(m) {
  // iLink 消息枚举：message_type 1=用户消息 / 2=BOT消息；item type 1=文本
  if (!m || m.message_type !== 1) return;
  const from = m.from_user_id;
  // 单账号白名单：非管理员直接忽略
  const adminId = getAdminId();
  if (adminId && from && from !== adminId) {
    console.log(`[WeChat] 忽略非管理员消息 from=${from}`);
    return;
  }
  const items = Array.isArray(m.item_list) ? m.item_list : [];
  const textItem = items.find((i) => i.type === 1 && i.text_item && i.text_item.text);
  if (!textItem) return;
  const text = String(textItem.text_item.text).trim();
  if (!text) return;

  console.log(`[WeChat] 收到消息: ${text.slice(0, 60)}`);
  // 立即回执，避免等待长任务无感知
  sendText(from, `收到：「${text.slice(0, 40)}」正在处理，请稍候…`, m).catch(() => {});
  // 异步执行完整链路，完成后推送结果
  processIncoming(from, text).catch((err) => {
    console.error('[WeChat] 链路失败:', err);
    sendText(from, `处理失败：${err.message}`, m).catch(() => {});
  });
}

/** 完整链路：系统命令 → 意图解析 →（Agent 执行 或 自由对话）→ 个性化回复 */
async function processIncoming(from, text) {
  // 0. 系统命令（帮助 / 状态查询 / 内容查询 / 订单）
  const commandReply = await handleCommand(text);
  if (commandReply !== null) {
    await sendText(from, String(commandReply).slice(0, 4000));
    return;
  }

  const intent = await parseIntent(text);
  let replyText;
  if (!intent.agentId || intent.confidence < 0.3) {
    // 自由对话
    replyText = await generateChatReply(text, intent);
  } else {
    const card = getAgentCard(intent.agentId);
    if (!card || card.status !== 'online') {
      replyText = `Agent「${card ? card.name : intent.agentId}」当前不可用，请稍后再试。`;
    } else {
      const res = await handleRequest(text, { channel: 'wechat', channelUser: from });
      if (res.error) {
        replyText = res.message;
      } else {
        const finalTask = await executeTask(res.task.id);
        if (finalTask.status === TASK_STATES.WAITING) {
          // 人控任务（如 Xujie）：等待老板确认；完成后由 task:done 订阅主动推送
          replyText = `任务已创建（${finalTask.id}），「${card.name}」需要老板确认后才会继续。完成后我会第一时间通知你。`;
        } else {
          // 终态任务：标记已通知，避免与 task:done 订阅重复推送
          if (finalTask.meta) finalTask.meta.notified = true;
          replyText = await generateChatReply(text, {
            ...intent,
            taskId: finalTask.id,
            agentName: card.name,
            taskStatus: finalTask.status,
          });
          // 成功任务附产物链接
          const productUrl = extractProductUrl(finalTask);
          if (productUrl) replyText += `\n📎 产物: ${productUrl}`;
        }
      }
    }
  }
  await sendText(from, String(replyText).slice(0, 4000));
}

// ---------- 系统命令与查询 ----------

/**
 * 系统命令路由：命中返回要发送的文本；未命中返回 null（走正常对话链路）
 */
async function handleCommand(text) {
  const t = text.trim();
  // 帮助 / 能力菜单
  if (/^(帮助|help|菜单|指令|你能做什么|你会什么|commands)$/i.test(t)) return buildHelpText();
  // 任务状态查询：任务 / 进度 / 状态 / 查询 [taskId]
  const taskM = t.match(/^(?:任务|进度|状态|查询)\s*(task_[a-zA-Z0-9_]+)?$/i);
  if (taskM) return buildTaskStatusText(taskM[1] || null);
  // 内容查询：歌曲 / 小说 / 族谱 / MV / 订单
  if (/^(歌曲|歌|作品)(列表|目录|清单|有哪些|都有什么)?$/i.test(t)) return buildSongsText();
  if (/^(小说|章节)(进度|列表|到哪|有哪些)?$/i.test(t)) return buildNovelText();
  if (/^族谱(\s+\S+)?$/.test(t)) return buildFamiliesText(t.replace(/^族谱\s*/, '') || null);
  if (/^mv(列表|清单|有哪些)?$/i.test(t)) return buildMvText();
  if (/^订单(列表|查询|最新)?$/.test(t)) return await buildOrdersText();
  // 回复跟进：回复 <联系人> <内容> → Ambassador 联系人档案（微信↔外部联动）
  if (/^回复\s+\S+\s+[\s\S]+$/.test(t)) return await buildForwardNoteText(t);
  return null;
}

/** 微信「回复」→ Ambassador 联系人跟进记录 */
async function buildForwardNoteText(text) {
  const m = text.match(/^回复\s+(\S+)\s+([\s\S]+)$/);
  if (!m) return '格式：回复 <联系人> <内容>。例：回复 xplan2026 好的，稍后给您详细方案。';
  const target = m[1];
  const content = m[2].trim();
  try {
    const resp = await fetch(`${AMBASSADOR_URL}/admin/forward-note`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identity: target, name: target, content }),
      signal: AbortSignal.timeout(5000),
    });
    const data = await resp.json();
    if (!resp.ok) throw new Error(data.error || `HTTP ${resp.status}`);
    return `✅ 已记录对「${target}」的跟进：${content.slice(0, 40)}${content.length > 40 ? '…' : ''}\n工作台「大使 → 交流对象」可查看完整档案。`;
  } catch (err) {
    return `转发失败: ${err.message}`;
  }
}

/** 帮助菜单：在线 Agent 列表 + 系统指令 */
function buildHelpText() {
  const cards = listAgents('all').filter((a) => a.status === 'online');
  const lines = ['【大副 · 使用帮助】', '我可以调度 Mirage-Studio 的创作 Agent：'];
  for (const c of cards) {
    lines.push(`- ${c.name}：${c.description || '创作任务'}`);
  }
  lines.push(
    '',
    '【系统指令】',
    '帮助 / 菜单 — 显示本帮助',
    '进度 / 状态 — 查看最近微信任务；任务 <任务ID> 查指定任务',
    '歌曲列表 / 小说进度 / 族谱 <家族> / MV / 订单 — 查询项目产物与订单',
  );
  return lines.join('\n');
}

/** 任务状态查询（默认取最近一条微信任务） */
function buildTaskStatusText(taskId) {
  let task = null;
  if (taskId) {
    task = getTask(taskId);
  } else {
    task = listTasks()
      .filter((t) => t.meta?.channel === 'wechat')
      .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0))[0];
  }
  if (!task) return '未找到任务。可发「任务 <任务ID>」或「进度」查看最近任务。';
  const card = getAgentCard(task.agentId);
  const icon = { pending: '⏳', running: '▶️', waiting: '⏸️', success: '✅', failed: '❌', cancelled: '🚫' };
  const lines = [
    `【任务 ${task.id}】`,
    `Agent: ${card?.name || task.agentId}`,
    `状态: ${icon[task.status] || ''} ${task.status}`,
    `指令: ${String(task.intent || '').slice(0, 60)}`,
  ];
  if (task.startedAt) lines.push(`开始: ${new Date(task.startedAt).toLocaleString('zh-CN')}`);
  if (task.completedAt) lines.push(`完成: ${new Date(task.completedAt).toLocaleString('zh-CN')}`);
  if (task.error) lines.push(`错误: ${String(task.error).slice(0, 200)}`);
  const url = extractProductUrl(task);
  if (url) lines.push(`产物: ${url}`);
  return lines.join('\n');
}

function buildSongsText() {
  const index = getProjectIndex();
  if (!index.songs.length) return '暂无已生成的歌曲。可发「写一首关于XX的歌」让我调度 Lemong。';
  return `【已生成歌曲 ${index.songs.length} 首】\n${index.songs.join('、')}\n\n发「写一首关于XX的歌」即可开始新创作。`;
}

function buildNovelText() {
  const index = getProjectIndex();
  if (!index.novels.length) return '暂无小说数据。';
  const lines = ['【小说进度】'];
  for (const n of index.novels) lines.push(`- ${n.name}：${n.chapters} 章`);
  lines.push('', '发「写《幻觉》下一章」即可续写。');
  return lines.join('\n');
}

function buildMvText() {
  const index = getProjectIndex();
  if (!index.mvs.length) return '暂无已完成的 MV 作品。';
  return `【MV 作品】\n${index.mvs.join('、')}`;
}

function buildFamiliesText(name) {
  const summary = getFamilySummary(name);
  if (!name) {
    if (!summary.families.length) return '暂无族谱数据。';
    const lines = ['【已登记家族】'];
    for (const f of summary.families) lines.push(`- ${f}`);
    lines.push('', '发「族谱 <家族名>」查看该家族详情。');
    return lines.join('\n');
  }
  if (summary.found) {
    return `【${summary.family}】成员 ${summary.memberCount} 人。详细族谱请到工作台「族谱」页面查看。`;
  }
  const index = getProjectIndex();
  return `未找到家族「${name}」。可用家族: ${index.families.join('、') || '暂无'}`;
}

/** 订单查询：直连 Ambassador admin API（同机 localhost 免 token） */
async function buildOrdersText() {
  try {
    const resp = await fetch(`${AMBASSADOR_URL}/admin/orders`, { signal: AbortSignal.timeout(5000) });
    const data = await resp.json();
    const items = Array.isArray(data.items) ? data.items : [];
    if (!items.length) return '暂无订单记录。';
    const lines = ['【最新订单】'];
    for (const o of items.slice(0, 5)) {
      const req = String(o.request || o.contact_name || o.conversation_id || '').slice(0, 40);
      lines.push(`- ${o.id} | ${o.status || 'new'} | ${req}`);
    }
    lines.push('', '详情见工作台「大使 → 订单」。');
    return lines.join('\n');
  } catch (err) {
    return `订单查询失败: ${err.message}`;
  }
}

/** 从任务结果/CLI stdout 提取产物路径 → 公开 URL */
function extractProductUrl(task) {
  const result = task?.result || {};
  const stdout = String(result.stdout || result.output || '');
  const m = stdout.match(/[\w\-/.]*data\/[\w\-/]+\.(?:mp3|mp4)/i);
  if (m) return buildProductUrl(m[0]);
  return null;
}

function buildProductUrl(relPath) {
  const idx = relPath.indexOf('data/');
  const rel = idx >= 0 ? relPath.slice(idx) : relPath;
  return `${PRODUCT_BASE}/${rel.replace(/^\/+/, '')}`;
}

/** task:done 订阅：微信发起的任务终态（老板确认等异步路径）→ 主动推送 */
function handleTaskDone(event, payload) {
  if (event !== 'task:done') return;
  const task = payload?.task;
  if (!task || task.meta?.channel !== 'wechat') return;
  if (task.status !== TASK_STATES.SUCCESS && task.status !== TASK_STATES.FAILED) return;
  if (task.meta?.notified) return;
  const to = task.meta.channelUser;
  if (!to) return;

  const card = getAgentCard(task.agentId);
  const agentName = card?.name || task.agentId;
  const lines = [`【${agentName} 任务完成】`, `任务: ${String(task.intent || '').slice(0, 60) || task.id}`];
  if (task.status === TASK_STATES.SUCCESS) {
    lines.push('状态: ✅ 已完成');
    const url = extractProductUrl(task);
    if (url) lines.push(`产物: ${url}`);
  } else {
    lines.push('状态: ❌ 失败');
    if (task.error) lines.push(`原因: ${String(task.error).slice(0, 200)}`);
  }
  lines.push(`任务ID: ${task.id}`);
  task.meta.notified = true;
  sendText(to, lines.join('\n')).catch((err) => {
    console.warn('[WeChat] 任务完成通知发送失败:', err.message);
  });
}

/** 发送文本消息（复用来源消息的会话上下文） */
export async function sendText(toUserId, content, sourceMsg = null) {
  if (!state.botToken) throw new Error('微信通道未登录');
  const msg = {
    from_user_id: '',
    to_user_id: toUserId,
    client_id: sourceMsg?.client_id || `node-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    message_type: 2, // BOT
    message_state: 2, // FINISH
    item_list: [{ type: 1, text_item: { text: content } }], // type 1 = 文本
    context_token: sourceMsg?.context_token || '',
  };
  const data = await apiPost(
    `${state.baseUrl}/ilink/bot/sendmessage`,
    { msg, base_info: { channel_version: CHANNEL_VERSION } },
    botHeaders(),
  );
  if (data.ret !== 0 && data.ret !== undefined) {
    throw new Error(`sendmessage ret=${data.ret}`);
  }
  return data;
}

// ---------- 生命周期 ----------
/** 初始化：加载持久化凭据；凭据有效且与白名单一致 → 直接启动消息循环 */
export function init() {
  // 订阅任务终态事件（老板确认等异步路径 → 微信主动推送）
  subscribe(handleTaskDone);

  const adminId = getAdminId();
  if (adminId) state.bound = true;
  credentials = loadCredentials();
  if (credentials) {
    state.updatesBuf = credentials.updatesBuf || '';
    if (adminId && credentials.userId === adminId) {
      state.botId = credentials.botId;
      state.botToken = credentials.botToken;
      state.baseUrl = credentials.baseUrl || DEFAULT_BASE_URL;
      console.log(`[WeChat] 凭据有效（botId=${state.botId}），自动启动消息循环`);
      startMessageLoop();
    } else if (adminId && credentials.userId !== adminId) {
      console.warn('[WeChat] 凭据与 WECHAT_ADMIN_ID 不匹配，清空凭据，等待重新扫码');
      credentials = null;
      fs.rmSync(CREDENTIALS_PATH, { force: true });
    } else {
      console.log('[WeChat] 已有凭据但未配置 WECHAT_ADMIN_ID，等待扫码绑定');
    }
  } else {
    console.log(
      adminId
        ? `[WeChat] 已配置管理员微信（${adminId.slice(0, 4)}…）但无凭据，等待扫码恢复会话`
        : '[WeChat] 未绑定管理员微信，等待扫码（admin-ui → 微信对话）',
    );
  }
  return getStatus();
}

/** 对外状态（脱敏，供 admin-ui 展示） */
export function getStatus() {
  return {
    bound: state.bound,
    running: state.running,
    botId: state.botId,
    qrcodeContent: state.qrcodeContent,
    qrcodeStatus: state.qrcodeStatus,
    lastError: state.lastError,
  };
}

/** 停止消息循环（测试/维护用） */
export function stop() {
  state.running = false;
  if (state.loopTimer) clearTimeout(state.loopTimer);
  if (state.qrcodeTimer) clearInterval(state.qrcodeTimer);
}
