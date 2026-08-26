/**
 * 订单模块 — 从对话提取需求单并创建订单 + 微信通知老板
 * - 订单字段规则提取（不额外消耗 LLM 免费额度）
 * - 微信通知走 Coordinator /internal/notify.wechat（仅 localhost），失败仅记日志
 */

/** 从对话文本提取订单字段 */
export function extractOrderFields(text, contact) {
  const t = text || '';
  const email = (t.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/) || [])[0] || '';
  const phone = (t.match(/1[3-9]\d{9}/) || [])[0] || '';
  const wechat = (t.match(/微信[:：]?\s*([a-zA-Z0-9_-]{5,})/) || [])[1] || '';
  const budgetMatch = t.match(/(?:预算|价格|报价|费用)[:：]?\s*([¥￥]?\s*\d[\d,]*\s*[万kwW]?)/);
  const budget = budgetMatch ? budgetMatch[1] : '';

  let projectType = '定制生产 Agent';
  if (/(标准部署|平台框架|整套部署|框架部署|全包部署)/.test(t)) projectType = '标准部署';
  else if (/(全案|整体方案|一整套|全流程)/.test(t)) projectType = '全案定制';
  else if (/(维护|迭代|运维|小版本|更新维护)/.test(t)) projectType = '维护与迭代';

  return {
    customer_name: contact?.name || '访客',
    contact: email || phone || wechat || '',
    project_type: projectType,
    description: t.slice(0, 500),
    budget: budget || '',
    expected_at: '',
  };
}

/** 是否像下单需求（规则兜底，intent=order 时必然触发） */
export function looksLikeOrder(text) {
  const t = (text || '').toLowerCase();
  return /(想做|想要|需要|能不能帮我|帮我做|定制|部署|开发|报价|预算)/.test(t)
    && /(agent|ai|博客|网站|平台|系统|机器人|小程序|自动化|部署)/.test(t);
}

/** 创建订单 + 关联会话 + 微信通知 */
export async function createOrderAndNotify(store, conv, contact, userText, coordinatorUrl) {
  const fields = extractOrderFields(userText, contact);
  const order = await store.createOrder({
    ...fields,
    conversation_id: conv?.id || null,
    contact_id: contact?.id || null,
  });
  if (conv) await store.updateConversation(conv.id, { order_id: order.id });
  await notifyWechat(order, coordinatorUrl);
  return order;
}

/** 微信通知（Coordinator 通道，失败仅记日志，订单已入库不丢失） */
export async function notifyWechat(order, coordinatorUrl) {
  const base = (coordinatorUrl || 'http://127.0.0.1:3100').replace(/\/$/, '');
  const content = `【新订单 #${order.id}】坐地虎接业务
称呼: ${order.customer_name}
项目: ${order.project_type}
预算: ${order.budget || '未填'}
联系方式: ${order.contact || '未填'}
需求: ${(order.description || '').slice(0, 200)}
时间: ${new Date(order.created_at).toLocaleString('zh-CN')}`;

  try {
    const resp = await fetch(`${base}/internal/notify.wechat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ content }),
    });
    if (!resp.ok) {
      console.warn(`[Ambassador] 微信通知失败: HTTP ${resp.status}（订单已入库 #${order.id}）`);
      return false;
    }
    console.log(`[Ambassador] 微信通知已发送 (订单 #${order.id})`);
    return true;
  } catch (err) {
    console.warn(`[Ambassador] 微信通知异常（订单已入库 #${order.id}）: ${err.message}`);
    return false;
  }
}
