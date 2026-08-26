/**
 * 轻量事件总线 — 任务终态等跨模块通知
 *
 * 用途: 通道模块（如微信 iLink）订阅任务终态事件，实现「任务完成 → 主动推送」
 * 设计: 发布-订阅；发布者不感知订阅者，避免 coordinator ↔ 通道循环依赖
 */

const subscribers = [];

/**
 * 订阅事件
 * @param {(event: string, payload: any) => void} fn
 */
export function subscribe(fn) {
  subscribers.push(fn);
}

/**
 * 发布事件
 * @param {string} event - 事件名（如 'task:done'）
 * @param {*} payload - 事件负载
 */
export function publish(event, payload) {
  for (const fn of subscribers) {
    try {
      fn(event, payload);
    } catch (err) {
      console.error(`[Notify] 订阅者异常: ${err.message}`);
    }
  }
}
