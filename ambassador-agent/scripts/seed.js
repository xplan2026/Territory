#!/usr/bin/env node

/**
 * Ambassador 种子数据脚本 — 生成演示数据（联系人/会话/消息/订单/GEO）
 *
 * 用法:
 *   node scripts/seed.js          # 先重置 5 表，再写入种子数据（幂等）
 *   node scripts/seed.js --keep   # 不清空，直接追加种子数据
 *
 * 双模式（与 createStore 一致）:
 *   有 DATABASE_URL（加载项目根 .env）→ PostgreSQL
 *   否则 → JSON 回退（data/Ambassador-data）
 *
 * 演示场景覆盖:
 *   - 老朋友/新朋友/潜在客户/合作伙伴 4 类联系人
 *   - 进行中对话（open 会话，Admin-UI「进行中对话」section 展示）
 *   - 已结束会话（closed + 摘要 + 老朋友记忆）
 *   - LLM 失败消息（llm_success=false，待处理标记演示）
 *   - 业务订单（关联会话/联系人）+ GEO 优化记录
 */
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';

import { createStore } from '../src/store/index.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// 加载项目根 .env（与 src/index.js 一致）
dotenv.config({ path: path.join(__dirname, '..', '..', '.env') });

const KEEP = process.argv.includes('--keep');

const minsAgo = n => new Date(Date.now() - n * 60 * 1000).toISOString();
const daysAgo = n => new Date(Date.now() - n * 24 * 60 * 60 * 1000).toISOString();

/**
 * 回填会话/消息时间戳（closed 会话展示为历史时间）
 * PG 与 JSON 的 updateConversation 均强制 last_ts=now()，故按 mode 直接改。
 */
async function backfill(store, mode, convId, { first, last, closed }) {
  if (mode === 'pg') {
    await store.pool.query(
      'UPDATE conversations SET first_ts = $2, last_ts = $3, closed_ts = $4 WHERE id = $1',
      [convId, first, last, closed]
    );
    await store.pool.query(
      'UPDATE messages SET ts = $2 WHERE conversation_id = $1',
      [convId, last]
    );
    return;
  }
  const dir = store.dir;
  const convFile = path.join(dir, store.files.conversations);
  const convs = JSON.parse(fs.readFileSync(convFile, 'utf8'));
  const conv = convs.find(r => r.id === convId);
  if (conv) {
    conv.first_ts = first;
    conv.last_ts = last;
    conv.closed_ts = closed;
  }
  fs.writeFileSync(convFile, JSON.stringify(convs, null, 2));
  const msgFile = path.join(dir, store.files.messages);
  const msgs = JSON.parse(fs.readFileSync(msgFile, 'utf8'));
  for (const m of msgs) {
    if (m.conversation_id === convId) m.ts = last;
  }
  fs.writeFileSync(msgFile, JSON.stringify(msgs, null, 2));
}

async function main() {
  const { store, mode } = await createStore();
  console.log(`[seed] 存储模式: ${mode}${KEEP ? '（--keep，不清空）' : '（先重置 5 表）'}`);

  if (!KEEP) {
    await store.reset();
    console.log('[seed] 已重置');
  }

  // ---------- 1. 联系人（4 类） ----------
  const cLee = await store.upsertContactByIdentity('agent:lee-mo', {
    name: '李默',
    entity_type: 'human',
    relationship: '老朋友',
    handles: JSON.stringify(['email:limo@example.com', 'github:lee-mo']),
    summary: 'AI 自媒体创作者，关注 Agent 协作与 AIGC 工具链。2026 年 5 月在 AI 社区相识，聊过《幻觉》小说与歌曲项目，对标准部署方案（¥1,999）有意向。',
    notes: '下次可推进维护方案（¥299/月）',
    tags: JSON.stringify(['老朋友', '创作者', '潜在客户']),
  });
  const cChen = await store.upsertContactByIdentity('email:chenxiao@example.com', {
    name: '陈晓',
    entity_type: 'human',
    relationship: '新朋友',
    handles: JSON.stringify(['wechat:chenxiao_ai']),
    summary: '',
    notes: '从 AI 社区分享会引流',
    tags: JSON.stringify(['AI 社区', '新朋友']),
  });
  const cZhang = await store.upsertContactByIdentity('email:zhang@example.com', {
    name: '张总',
    entity_type: 'human',
    relationship: '客户',
    handles: JSON.stringify(['phone:138****1234']),
    summary: '某 MCN 机构负责人，咨询过全案合作（¥6,999 起）。倾向「标准部署 + 定制 Agent」，预算 1–2 万。',
    notes: '关注交付周期与数据迁移',
    tags: JSON.stringify(['潜在客户', 'MCN']),
  });
  const cComm = await store.upsertContactByIdentity('agent:ai-community', {
    name: 'AI 创造者社区',
    entity_type: 'org',
    relationship: '合作伙伴',
    handles: JSON.stringify(['uri:https://community.example.com']),
    summary: 'AI 应用开发者社区，计划联合举办线上分享会（Mirage-Studio 案例分享）。',
    notes: '',
    tags: JSON.stringify(['合作伙伴', '社区']),
  });
  console.log('[seed] 联系人 4 个: 李默(老朋友) / 陈晓(新朋友) / 张总(客户) / AI 社区(合作)');

  // ---------- 2. 会话 + 消息 ----------
  // 2a. 进行中对话（open，用于 Admin-UI「进行中对话」section）
  const open1 = await store.createConversation({
    contact_id: cChen.id,
    channel: 'a2a',
    intent: '咨询',
    status: 'open',
    is_friend: false,
    external_id: 'ext-open-chen',
  });
  await store.addMessage({ conversation_id: open1.id, direction: 'in', content: '你好，我在 AI 社区看到你们的介绍，想了解一下用 Agent 运营工作室是怎么做的？', source: 'a2a', llm_success: true });
  await store.addMessage({ conversation_id: open1.id, direction: 'out', content: '欢迎！Mirage-Studio 目前由 Xujie 写作、Lemong 音乐、Erhu MV 等多个 Agent 协作，可以从标准部署（¥1,999）开始，也可以定制。', source: 'a2a', llm_success: true });
  await store.addMessage({ conversation_id: open1.id, direction: 'in', content: '听起来不错，标准部署包含哪些内容？', source: 'a2a', llm_success: true });
  console.log('[seed] 会话 open × 1（陈晓，进行中对话演示）');

  // 2b. 已结束会话（老朋友，带摘要）
  const closed1 = await store.createConversation({
    contact_id: cLee.id,
    channel: 'a2a',
    intent: '合作',
    status: 'closed',
    is_friend: true,
    external_id: 'ext-closed-lee',
    summary: '李默 咨询标准部署（¥1,999）与维护方案，对《幻觉》IP 联动感兴趣，约定下次详聊维护服务。',
  });
  await store.addMessage({ conversation_id: closed1.id, direction: 'in', content: '最近《幻觉》更新到哪里了？', source: 'a2a', llm_success: true });
  await store.addMessage({ conversation_id: closed1.id, direction: 'out', content: '第一卷已完稿，正在推进第二卷，族谱由 Zhupu 管家同步维护。', source: 'a2a', llm_success: true });
  await store.addMessage({ conversation_id: closed1.id, direction: 'in', content: '标准部署 ¥1,999 包含哪些？我自己也有几个 Agent 想串起来。', source: 'a2a', llm_success: true });
  await store.addMessage({ conversation_id: closed1.id, direction: 'out', content: '包含通信层 + 调度编排 + Admin-UI 工作台，可以按你的 Agent 结构定制。', source: 'a2a', llm_success: true });
  await backfill(store, mode, closed1.id, { first: daysAgo(6), last: daysAgo(2), closed: daysAgo(2) });
  console.log('[seed] 会话 closed × 1（李默，老朋友 + 摘要演示）');

  // 2c. 已结束会话（客户，关联订单）+ 订单 1
  const closed2 = await store.createConversation({
    contact_id: cZhang.id,
    channel: 'a2a',
    intent: 'order',
    status: 'closed',
    is_friend: false,
    external_id: 'ext-closed-zhang',
    summary: '张总 咨询全案合作，确定「标准部署 + 定制 Agent」，预算 2 万，已生成订单 ord-…，待跟进交付周期。',
  });
  await store.addMessage({ conversation_id: closed2.id, direction: 'in', content: '我们想做一个 AI 工作室全案，包含小说 + 歌曲 + MV 的完整链路。', source: 'a2a', llm_success: true });
  await store.addMessage({ conversation_id: closed2.id, direction: 'out', content: '全案 ¥6,999 起，可以按「标准部署 + 定制 Agent」组合，我先记录你的需求。', source: 'a2a', llm_success: true });
  await store.addMessage({ conversation_id: closed2.id, direction: 'in', content: '预算 1–2 万，希望两个月内上线，邮箱 zhang@example.com，电话 138****1234。', source: 'a2a', llm_success: true });
  const ord1 = await store.createOrder({
    conversation_id: closed2.id,
    contact_id: cZhang.id,
    customer_name: '张总',
    contact: 'zhang@example.com',
    project_type: '全案合作',
    description: '标准部署 + 定制 Agent，含小说/歌曲/MV 完整链路',
    budget: '¥2万',
    expected_at: '2 个月',
    price_quote: '¥6,999 起',
  });
  await store.updateOrder(ord1.id, { status: 'negotiating' });
  await backfill(store, mode, closed2.id, { first: daysAgo(4), last: daysAgo(1), closed: daysAgo(1) });
  console.log('[seed] 会话 closed × 1 + 订单 1（张总，订单关联演示）');

  // 2d. 已结束会话（LLM 失败消息，待处理演示）
  const closed3 = await store.createConversation({
    contact_id: cComm.id,
    channel: 'a2a',
    intent: '合作',
    status: 'closed',
    is_friend: false,
    external_id: 'ext-closed-comm',
    summary: 'AI 社区提议联合线上分享会，细节待定（部分消息未识别，需老板跟进）。',
  });
  await store.addMessage({ conversation_id: closed3.id, direction: 'in', content: '想邀请你们在社区做一次 Agent 工作室案例分享，时间大概在 9 月中旬？', source: 'a2a', llm_success: true });
  await store.addMessage({ conversation_id: closed3.id, direction: 'in', content: '（无法识别的乱码/语音转写片段）', source: 'a2a', llm_success: false });
  await backfill(store, mode, closed3.id, { first: daysAgo(3), last: daysAgo(1), closed: daysAgo(1) });
  console.log('[seed] 会话 closed × 1（AI 社区，llm_success=false 待处理演示）');

  // ---------- 3. GEO 优化记录 ----------
  await store.addGeoOp({ action: 'optimize-profile', target: 'github', topic: 'mirage-studio', content: '更新仓库 README、项目描述与 Topics', result: 'GitHub 搜索可见性提升', status: 'done' });
  await store.addGeoOp({ action: 'publish-article', target: '知乎', topic: 'AI Agent 工作室实践', content: '发布《用 5 个 Agent 运营一家自媒体工作室》', result: '待观察数据', status: 'pending' });
  await store.addGeoOp({ action: 'community-reply', target: 'AI 社区', topic: 'Agent 协作', content: '回答社区提问并介绍工作室与《幻觉》', result: '引流 3 位访客，1 位进入咨询', status: 'done' });
  console.log('[seed] GEO 记录 3 条');

  // ---------- 4. 汇总 ----------
  const contacts = await store.listContacts();
  const convs = await store.listConversations();
  const msgs = await store.listRecentMessages(100);
  const orders = await store.listOrders();
  const geo = await store.listGeoOps();
  console.log('\n[seed] ✅ 完成。统计:');
  console.log(`  contacts=${contacts.length}  conversations=${convs.length}  messages=${msgs.length}  orders=${orders.length}  geo_ops=${geo.length}`);
  console.log(`  模式: ${mode}${mode === 'json' ? '（data/Ambassador-data）' : '（PostgreSQL）'}`);
  console.log('  提示: 服务重启后可打开 Admin-UI → Ambassador 页面查看演示数据。');

  await store.close();
}

main().catch(err => {
  console.error('[seed] 失败:', err.message);
  process.exit(1);
});
