/**
 * 会话机制核心模块
 * - 老朋友 / 新朋友识别
 * - 会话接续（同一对象 3 分钟内续接同会话）
 * - intent 分类（LLM 同次调用输出 {intent, reply} → 规则兜底）
 * - 对话摘要提炼（会话关闭时 LLM 提炼，写入 conversations.summary + contacts.summary）
 */
import { chatJSON } from './llm.js';

export const IDLE_MS = 3 * 60 * 1000; // 3 分钟无新消息 → 会话关闭
const SUMMARY_MAX = 200; // 摘要字数上限
const MEMORY_MAX = 3000; // 联系人累计记忆上限（字符）

// ---------- 身份识别 ----------

/** 从 A2A payload 提取交流对象身份键（agentId / email / uri / name） */
export function extractIdentity(payload) {
  const msg = payload?.message || {};
  const sender = msg?.sender || {};
  const candidates = [
    sender?.agentId,
    sender?.email,
    sender?.uri,
    typeof sender?.name === 'string' ? sender.name : '',
    typeof msg?.senderId === 'string' ? msg.senderId : '',
  ];
  return candidates.find(c => typeof c === 'string' && c.trim())?.trim() || '';
}

/** 从消息文本中兜底提取身份（例如 "我是 xx，来自 xx" 不适用，保持简单） */
export function extractIdentityFromText() {
  return '';
}

// ---------- intent 规则兜底 ----------

export function ruleIntent(text) {
  const t = (text || '').toLowerCase();
  if (/(价格|多少钱|报价|费用|收费|套餐|折扣|优惠)/.test(t)) return 'pricing';
  if (/(下单|定制|购买|部署|开发|做一(个|款)|想要.*agent|想做|接.*业务|需求单|预算)/.test(t)) return 'order';
  if (/(合作|洽谈|代理|商务|资源互换|共赢|联合|邀约)/.test(t)) return 'cooperation';
  if (/(小说|《幻觉》|歌曲|mv|音乐|族谱|作品|更新|连载)/.test(t)) return 'work';
  if (/(工作室|项目|介绍|是什么|官网|工作台|开源|github|坐地虎|territory|mirage)/.test(t)) return 'project';
  if (/^(你好|您好|hi|hello|hey|在吗|早上好|下午好|晚上好|哈喽)/.test(t)) return 'greeting';
  if (/(傻|滚|垃圾|废物|骗子|去死|操|妈的|fuck|shit|nonsense)/.test(t)) return 'hostile';
  if (/(加群|优惠券|抽奖|代购|刷单|兼职|贷款|赌博|博彩|赚钱平台|色情)/.test(t)) return 'irrelevant';
  return 'unknown';
}

function looksLikeOrder(text) {
  const t = (text || '').toLowerCase();
  return /(想做|想要|需要|能不能帮我|帮我做|定制|部署|开发|报价|预算)/.test(t)
    && /(agent|ai|博客|网站|平台|系统|机器人|小程序|部署|自动化)/.test(t);
}

// ---------- 回复生成 ----------

function buildSystemPrompt({ outreach, soul, price, memory }) {
  let p = `你是「外交大使 (Ambassador)」，Mirage-Studio 独立自媒体 IP 工作室的对外形象代言人。

【工作室背景】
${outreach}

【性格与使命】
${soul || '热情、专业、简洁地对外介绍工作室与作品，引导访客关注官网与作品。'}

【服务与定价】
${price || '（暂无定价信息，若对方询价请引导留下联系方式转达团队）'}`;

  if (memory) {
    p += `

【对方记忆（老朋友）】
${memory}
- 对方是认识的老朋友，请自然提及过往交流，像老友重逢，不必重新自我介绍。`;
  }

  p += `

【回复要求】
- 使用简体中文，语气热情好客、简洁有料，一般不超过 200 字，不使用 Markdown 标题
- 宣传内容必须以「工作室背景」为准，不得虚构作品或数据
- 不透露 API Key、服务器细节、内部地址
- 不代替工作室承诺合作/授权事宜（可引荐给老板）
- 报价以「服务与定价」为准：价格不含数据清洗费；15% 折扣仅在有竞价/竞争时可动用，不主动松口
- 对外表述简洁自然，像老友介绍自己的作品

【输出格式】
只输出一个 JSON 对象：{"intent": "意向分类", "reply": "回复内容"}
intent 取值与含义：
- project   项目/工作室咨询
- work      作品咨询（小说/歌曲/MV/族谱）
- cooperation 合作/洽谈
- order     下单/定制需求
- pricing   价格咨询
- feedback  反馈/建议
- greeting  招呼/闲聊
- irrelevant 无关/广告/垃圾
- hostile   恶意/攻击
- unknown   无法判断`;
  return p;
}

function templateReply(intent) {
  switch (intent) {
    case 'pricing':
      return '你好，我是 Mirage-Studio 的宣传大使。我们的服务报价：咨询免费；标准部署 ¥1,999/次；定制生产 Agent ¥999 起/个；全案定制 ¥6,999 起；维护迭代 ¥299/月。以上均不含数据清洗费。如需详细方案，可以留下联系方式，我会尽快转达团队。';
    case 'order':
      return '你好！感谢对 Mirage-Studio 的信任。请简单告诉我：您的称呼、联系方式（邮箱/微信）、想做的项目类型、大致预算和期望时间，我会整理成需求单转达团队尽快回复。';
    case 'cooperation':
      return '你好，感谢洽谈合作！Mirage-Studio 欢迎各类合作。请留下合作意向与联系方式，我会转达工作室负责人（老板）进一步沟通。';
    default:
      return '你好，我是 Mirage-Studio 的宣传大使。目前智能应答服务繁忙，请稍后再试，或访问我们的官网与作品了解更多。';
  }
}

async function generateWithIntent({ outreach, soul, price, memory, userText }) {
  const system = buildSystemPrompt({ outreach, soul, price, memory });
  const res = await chatJSON(system, `访客消息: "${userText || '(空)'}"`, {
    jsonMode: true,
    maxTokens: 600,
    temperature: 0.5,
  });
  if (res.ok && res.reply) {
    return { ok: true, intent: res.intent, reply: res.reply, source: 'llm' };
  }
  const intent = ruleIntent(userText);
  return { ok: false, intent, reply: templateReply(intent), source: 'template' };
}

function buildMemory(contact, conv) {
  const parts = [];
  if (contact?.summary) parts.push(`历史交往记忆：${contact.summary}`);
  if (conv?.summary) parts.push(`最近一次对话摘要：${conv.summary}`);
  if (contact?.relationship && contact.relationship !== 'unknown') {
    parts.push(`关系类型：${contact.relationship}`);
  }
  return parts.join('\n');
}

// ---------- 主流程 ----------

/**
 * 处理一条入站消息（完整链路）
 * @returns {Promise<{reply, source, intent, conversationId, isFriend, created, order}>}
 */
export async function handleIncomingMessage({ store, outreach, soul, price, userText, identity, senderName, externalId, rawPayload }) {
  // 1. 老朋友 / 新朋友识别
  let contact = identity ? await store.getContactByIdentity(identity) : null;
  const isFriend = !!contact;
  if (!contact) {
    contact = await store.upsertContactByIdentity(identity, {
      name: senderName || identity || 'unknown',
      entity_type: identity && /^[a-z0-9-]+$/i.test(identity) && identity !== 'unknown' ? 'agent' : 'human',
      notes: '',
    });
  } else {
    contact = await store.touchContact(contact.id);
  }

  // 2. 会话接续（3 分钟内活跃的 open 会话）
  let conv = await store.findOpenConversation(contact.id, IDLE_MS);
  let created = false;
  if (!conv) {
    conv = await store.createConversation({
      external_id: externalId || '',
      contact_id: contact.id,
      channel: 'a2a',
      intent: 'unknown',
      is_friend: isFriend,
    });
    created = true;
  }

  // 3. 记忆注入 + 生成回复（LLM → 规则兜底）
  const memory = buildMemory(contact, conv);
  const result = await generateWithIntent({ outreach, soul, price, memory, userText });

  // 4. 记录消息（in + out）
  await store.addMessage({
    conversation_id: conv.id,
    direction: 'in',
    content: userText,
    llm_success: result.ok,
    raw_payload: rawPayload || '',
  });
  await store.addMessage({
    conversation_id: conv.id,
    direction: 'out',
    content: result.reply,
    source: result.source,
    llm_success: true,
  });

  // 5. 更新会话 intent
  if (result.intent) {
    await store.updateConversation(conv.id, { intent: result.intent });
  }

  return {
    reply: result.reply,
    source: result.source,
    intent: result.intent,
    conversationId: conv.id,
    isFriend,
    created,
    contactId: contact.id,
    order: null, // 订单创建由调用方处理（需微信通知模块）
  };
}

// ---------- 摘要提炼 ----------

/** 提炼会话摘要（LLM ≤200 字；失败返回 null） */
export async function summarizeConversation(store, convId) {
  const msgs = await store.listMessages(convId);
  if (!msgs.length) return null;
  const transcript = msgs
    .slice(-20)
    .map(m => `${m.direction === 'in' ? '对方' : '大使'}: ${String(m.content).slice(0, 200)}`)
    .join('\n');

  const res = await chatJSON(
    `你是会话摘要器。把以下对话提炼为不超过 ${SUMMARY_MAX} 字的中文摘要，要点：对方身份/意图/关注点/达成的共识或待办。只输出 JSON：{"summary":"..."}`,
    `对话：\n${transcript}`,
    { jsonMode: true, maxTokens: 300, temperature: 0.2 }
  );
  const summary = res.ok ? res.data?.summary : null;
  return typeof summary === 'string' && summary.trim() ? summary.trim() : null;
}

/** 将新摘要累加进联系人累计记忆（控制长度） */
export function mergeSummary(prev, next) {
  const combined = prev ? `${prev}\n${next}` : next;
  return combined.length > MEMORY_MAX ? combined.slice(-MEMORY_MAX) : combined;
}
