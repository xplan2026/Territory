/**
 * LLM 封装 — 智谱免费模型（严禁付费模型，单引擎无降级链）
 * 同一次调用输出 { intent, reply } 结构
 */
const ZHIPU_BASE = (process.env.ZHIPU_BASE_URL || 'https://open.bigmodel.cn/api/paas/v4').replace(/\/$/, '');

export function getModel() {
  return process.env.AMBASSADOR_LLM_MODEL || process.env.ZHIPU_MODEL || 'glm-4-flash';
}

function buildPrompt(system, user) {
  return [
    { role: 'system', content: system },
    { role: 'user', content: user },
  ];
}

/**
 * 调用 LLM，要求输出 JSON { intent, reply }
 * @param {string} system 系统提示
 * @param {string} user 用户消息
 * @param {object} opts { maxTokens, temperature, jsonMode }
 * @returns {Promise<{ok: boolean, intent?: string, reply?: string, raw?: string, error?: string}>}
 */
export async function chatJSON(system, user, opts = {}) {
  const apiKey = process.env.ZHIPU_API_KEY;
  if (!apiKey) return { ok: false, error: 'ZHIPU_API_KEY 未配置' };

  const model = getModel();
  const body = {
    model,
    messages: buildPrompt(system, user),
    temperature: opts.temperature ?? 0.3,
    max_tokens: opts.maxTokens ?? 1000,
  };
  if (opts.jsonMode) body.response_format = { type: 'json_object' };

  try {
    const resp = await fetch(`${ZHIPU_BASE}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify(body),
    });

    if (!resp.ok) {
      const text = await resp.text().catch(() => '');
      return { ok: false, error: `HTTP ${resp.status}: ${text.slice(0, 200)}` };
    }

    const data = await resp.json();
    const content = data?.choices?.[0]?.message?.content || '';
    const parsed = parseJSON(content);
    if (!parsed) return { ok: false, error: 'LLM 输出非有效 JSON', raw: content };

    return {
      ok: true,
      data: parsed, // 完整 JSON 对象（可用于摘要等场景）
      intent: parsed.intent || 'unknown',
      reply: typeof parsed.reply === 'string' ? parsed.reply : JSON.stringify(parsed.reply || ''),
      raw: content,
    };
  } catch (err) {
    return { ok: false, error: err.message };
  }
}

function parseJSON(text) {
  try {
    return JSON.parse(text);
  } catch {
    // 尝试提取首个 { } 块
    const m = text.match(/\{[\s\S]*\}/);
    if (!m) return null;
    try {
      return JSON.parse(m[0]);
    } catch {
      return null;
    }
  }
}
