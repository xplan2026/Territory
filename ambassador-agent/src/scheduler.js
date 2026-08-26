/**
 * 定时任务
 * - 关闭超时会话（last_ts > 3 分钟 且 open）并提炼摘要 → 累加 contacts.summary
 * - 90 天消息清理（可配 AMBASSADOR_MSG_RETENTION_DAYS）
 */
import { summarizeConversation, mergeSummary } from './conversation.js';

/** 启动定时任务，返回 stop 函数 */
export function startScheduler(store, { idleMs, retentionDays, intervalMs, logger = console }) {
  const idle = idleMs || 3 * 60 * 1000;
  const retDays = retentionDays || 90;
  const interval = intervalMs || 60 * 1000;

  const timer = setInterval(async () => {
    try {
      await closeIdleConversations(store, idle, logger);
      await cleanupExpired(store, retDays, logger);
    } catch (err) {
      logger.error('[Ambassador] 定时任务失败:', err.message);
    }
  }, interval);

  // 启动时立即执行一次
  setTimeout(() => {
    closeIdleConversations(store, idle, logger).catch(() => {});
  }, 5000);

  return () => clearInterval(timer);
}

/** 关闭超时会话 + 提炼摘要 + 累加联系人记忆 */
async function closeIdleConversations(store, idleMs, logger) {
  const open = await store.listConversations({ status: 'open' });
  const cutoff = Date.now() - idleMs;

  for (const conv of open) {
    if (new Date(conv.last_ts).getTime() >= cutoff) continue;

    // 提炼摘要（失败重试一次）
    let summary = await summarizeConversation(store, conv.id);
    if (!summary) summary = await summarizeConversation(store, conv.id);

    await store.closeConversation(conv.id, summary || null);

    // 累加进联系人累计记忆
    if (summary && conv.contact_id) {
      const contact = await store.getContact(conv.contact_id);
      if (contact) {
        await store.updateContact(contact.id, { summary: mergeSummary(contact.summary || '', summary) });
      }
    }
    logger.log(`[Ambassador] 会话 ${conv.id} 已关闭${summary ? '（摘要已提炼）' : '（摘要失败，已跳过）'}`);
  }
}

/** 90 天消息/会话清理（订单关联保留） */
async function cleanupExpired(store, retentionDays, logger) {
  const result = await store.cleanupExpired(retentionDays);
  if (result.removedConvs || result.removedMsgs) {
    logger.log(`[Ambassador] 清理完成: 会话 -${result.removedConvs}, 消息 -${result.removedMsgs}`);
  }
}
