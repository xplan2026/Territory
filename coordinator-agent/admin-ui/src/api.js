// 生产：Nginx proxy_pass /admin/* → localhost:3100
// 开发：Vite proxy 自动转发 /admin → localhost:3100
const API_BASE = '/admin';

function getAuthHeaders() {
  const jwt = localStorage.getItem('coordinator_jwt');
  const headers = { 'Content-Type': 'application/json' };
  if (jwt) headers['Authorization'] = `Bearer ${jwt}`;
  return headers;
}

function getJwt() {
  return localStorage.getItem('coordinator_jwt') || '';
}

async function request(path, options = {}) {
  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers: { ...getAuthHeaders(), ...(options.headers || {}) },
  });

  if (res.status === 401) {
    localStorage.removeItem('coordinator_jwt');
    window.location.href = '/workbench/login';
    throw new Error('Unauthorized');
  }

  const contentType = res.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    return res.json();
  }
  return res.text();
}

/** 生成带 token 的媒体 URL（供 <audio>/<video>/<img> 使用） */
export function mediaUrl(relPath) {
  return `${API_BASE}/data/raw?path=${encodeURIComponent(relPath)}&token=${encodeURIComponent(getJwt())}`;
}

export const api = {
  // ---- Dashboard / Agent / 任务 ----
  getDashboard: () => request('/dashboard'),
  getAgents: () => request('/agents'),
  getAgent: (id) => request(`/agents/${id}`),
  getTasks: (status) => request(`/tasks${status ? `?status=${status}` : ''}`),
  getTask: (id) => request(`/tasks/${id}`),
  createTask: (data) => request('/tasks', { method: 'POST', body: JSON.stringify(data) }),
  executeTask: (id) => request(`/tasks/${id}/execute`, { method: 'POST' }),
  cancelTask: (id) => request(`/tasks/${id}/cancel`, { method: 'POST' }),
  retryTask: (id) => request(`/tasks/${id}/retry`, { method: 'POST' }),

  // ---- Data 产物浏览器 ----
  getDataTree: (root = '', depth = 6) =>
    request(`/data/tree?root=${encodeURIComponent(root)}&depth=${depth}`),
  getDataFile: (relPath) => request(`/data/file?path=${encodeURIComponent(relPath)}`),
  saveDataFile: (relPath, content) =>
    request(`/data/file?path=${encodeURIComponent(relPath)}`, {
      method: 'PUT',
      body: JSON.stringify({ content }),
    }),
  searchData: (q) => request(`/data/search?q=${encodeURIComponent(q)}`),
  getDataStats: () => request('/data/stats'),

  // ---- 聊天 ----
  chat: (message) => request('/chat', { method: 'POST', body: JSON.stringify({ message }) }),

  // ---- 微信通道（iLink-bot）----
  wechat: {
    getStatus: () => request('/wechat/status'),
    getQrcode: () => request('/wechat/qrcode', { method: 'POST' }),
  },

  // ---- Writer Skill API ----
  writer: {
    getSkills: () => request('/writer/skills'),
    // 角色档案
    getCharacters: () => request('/writer/characters'),
    getCharacter: (name) => request(`/writer/characters/${encodeURIComponent(name)}`),
    saveCharacter: (name, title, content) =>
      request('/writer/characters', { method: 'POST', body: JSON.stringify({ name, title, content }) }),
    getCharacterTimeline: (name) => request(`/writer/characters/${encodeURIComponent(name)}/timeline`),
    // 大纲
    getOutline: () => request('/writer/outline'),
    saveOutline: (outline, plan) =>
      request('/writer/outline', { method: 'POST', body: JSON.stringify({ outline, plan }) }),
    // 章节与进度
    getChapters: () => request('/writer/chapters'),
    getChapter: (file) => request(`/writer/chapters/${encodeURIComponent(file)}`),
    // 思想笔记
    getNotes: () => request('/writer/notes'),
    saveNote: (name, title, content, tags) =>
      request('/writer/notes', { method: 'POST', body: JSON.stringify({ name, title, content, tags }) }),
    deleteNote: (name) => request(`/writer/notes/${encodeURIComponent(name)}`, { method: 'DELETE' }),
    // 素材
    getBenchmarks: () => request('/writer/benchmarks'),
    getWorldbuilding: () => request('/writer/worldbuilding'),
    getTracking: () => request('/writer/tracking'),
    // 章节修改联动
    getFeedback: (chapter) => request(`/writer/feedback${chapter ? `?chapter=${encodeURIComponent(chapter)}` : ''}`),
    addFeedback: (chapter, content, dimension) =>
      request('/writer/feedback', { method: 'POST', body: JSON.stringify({ chapter, content, dimension }) }),
    setFeedbackStatus: (id, status) =>
      request(`/writer/feedback/${id}/status`, { method: 'POST', body: JSON.stringify({ status }) }),
    getImpact: (q) => request(`/writer/impact?q=${encodeURIComponent(q)}`),
    getQuality: () => request('/writer/quality'),
  },

  // ---- Ambassador 对外宣传 ----
  ambassador: {
    getStatus: () => request('/ambassador/status'),
    getOutreach: () => request('/ambassador/outreach'),
    saveOutreach: (content) =>
      request('/ambassador/outreach', { method: 'PUT', body: JSON.stringify({ content }) }),
    getInteractions: (limit = 50) => request(`/ambassador/interactions?limit=${limit}`),
    getRecords: (limit = 50) => request(`/ambassador/records?limit=${limit}`),
    addRecord: (data) => request('/ambassador/records', { method: 'POST', body: JSON.stringify(data) }),
    getContacts: () => request('/ambassador/contacts'),
    addContact: (data) => request('/ambassador/contacts', { method: 'POST', body: JSON.stringify(data) }),
    testSend: (message) => request('/ambassador/test-send', { method: 'POST', body: JSON.stringify({ message }) }),
    // 会话（进行中对话 / 会话记录）
    getConversations: ({ status, intent } = {}) => {
      const qs = new URLSearchParams();
      if (status) qs.set('status', status);
      if (intent) qs.set('intent', intent);
      const q = qs.toString();
      return request(`/ambassador/conversations${q ? `?${q}` : ''}`);
    },
    getConversation: (id) => request(`/ambassador/conversations/${id}`),
    setConversationIntent: (id, patch) =>
      request(`/ambassador/conversations/${id}/intent`, { method: 'POST', body: JSON.stringify(patch) }),
    // 订单
    getOrders: () => request('/ambassador/orders'),
    // GEO
    getGeoOps: () => request('/ambassador/geo-ops'),
    addGeoOp: (data) => request('/ambassador/geo-ops', { method: 'POST', body: JSON.stringify(data) }),
  },

  // ---- 工具 ----
  mediaUrl,
};

export default api;
