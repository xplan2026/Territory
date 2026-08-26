---
Updated: 2026-08-25
生命周期: 永久保存
保存位置: docs/standard/iLink-bot优化与部署.md
---

# iLink-bot 优化与部署

> **创建日期**: 2026-08-25 | **版本**: 1.0
> **参考**: `docs/standard/mirage-studio-positioning.md`、`coordinator-agent/AGENTS.md`、`coordinator-agent/TODO.md`

---

## 一、背景

iLink-bot（微信机器人）已上线并正常通信，作为 Coordinator-Agent 的**随身移动终端**：管理员可随时在微信发起指令、跟踪任务、接收通知。

本次优化在**不新增会话持久层**的前提下，围绕「任务完成通知、知识库注入、内容查询命令族、Xujie 人控闭环、产物链接、Ambassador 双向联动」六个方向实施，并已部署至线上服务器。

**决策剔除**（用户最终决策，2026-08-25）：
- ❌ **不实现** 会话持久层（iLink-bot 与 admin-ui Chat 共用同一意图解析/调度/状态机，会话互不可见但无需额外持久化）
- ❌ **不实现** 主动推送（Proactive）定时（如每日 09:00）推送
- ❌ **不实现** 快捷命令面板（斜杠命令体系）

---

## 二、能力全景

| 维度 | 优化前 | 优化后 |
|------|--------|--------|
| 知识库 | 未接入（仅知 Agent 列表，不知项目内容） | **注入项目产物索引**（歌曲/小说/族谱/MV），LLM 防虚构 |
| 任务状态 | 只能发起，等待执行结果 | **主动推送**完成/失败通知 + 产物链接 |
| 内容查询 | 无 | **命令族**：歌曲/小说/族谱/MV/订单即时查询 |
| Xujie 人控 | 无法感知「等待人控」 | WAITING 状态明确提示「完成后通知你」 |
| Ambassador | 无联动 | **双向联动**：新访客微信通知 + 微信「回复」落地跟进 |

---

## 三、六项增强详解

### 3.1 任务完成通知（事件总线）

- 新建 `coordinator-agent/src/notify.js`：轻量事件总线 `publish(event, payload)` / `subscribe(handler)`，解耦 coordinator ↔ 通道，避免循环依赖
- `coordinator.js` 的 `acknowledgeTask` 在任务进入终态后发布 `task:done`：
  ```js
  const finalTask = getTask(taskId);
  publish('task:done', { task: finalTask });
  return finalTask;
  ```
- `wechat-ilink.js` 的 `handleTaskDone` 订阅 `task:done`：仅微信来源通道（`task.meta.channel === 'wechat'`）且未通知过（`meta.notified`）才主动推送，防止重复推送
- WAITING（人控）任务提示「任务已进入人控，完成后通知你」；SUCCESS 附 `📎 产物: URL`

### 3.2 知识库注入（防虚构）

- 新建 `coordinator-agent/src/intent/knowledge.js`：扫描 `data/` 目录生成项目索引（`getProjectIndex` / `formatIndexText` / `getFamilySummary`），5 分钟 TTL 缓存
- `reply.js` 的 `buildSystemPrompt()` 注入「【项目产物现状】」区块（`formatIndexText(...).slice(0, 800)`），明确要求 LLM 不得虚构产物
- 内部消费场景，隐私与敏感信息可放宽，但**产物描述必须基于索引**

### 3.3 内容查询命令族

`wechat-ilink.js` 的 `handleCommand(text)` 先于自由对话/Agent 执行，命中返回文本直接发送：

| 命令 | 说明 |
|------|------|
| `帮助` / `菜单` | 命令说明 |
| `进度` / `任务 <ID>` | 任务状态查询 |
| `歌曲列表` | Music 歌曲产物 |
| `小说进度` | Writer 小说章节进度 |
| `族谱 <家族>` | Zhupu 家族族谱摘要 |
| `MV` | Singer MV 作品 |
| `订单列表` | Ambassador 订单 |
| `回复 <联系人> <内容>` | 微信转发跟进（见 3.6） |

### 3.4 Xujie 人控闭环

> **人控执行者 = 老板（米丰 / Mifon）**：WAITING 状态等待老板在 WebIDE 确认执行；「人控」仅作表述保留。

- 创作类任务进入 WAITING（人控）状态时，微信明确提示「已进入人控，完成后通知老板」
- 老板确认完成后 `acknowledgeTask` 发布 `task:done` → 微信收到完成通知

### 3.5 产物链接

- 任务 SUCCESS 时自动附 `📎 产物: {PRODUCT_BASE}/data/...` 链接
- `PRODUCT_BASE = https://a-o-c.cc.cd`（可用 env `PRODUCT_BASE` 覆盖）
- 服务器 nginx 两个站点均配置 `location /data/ { alias /opt/mirage-studio/data/; }`，产物可直接访问

### 3.6 Ambassador 双向联动

**外部 → 微信**：`ambassador-agent/src/index.js` 新增 `notifyWechatNewVisitor(name, identity, text)`，新访客（非好友）首条消息 → `POST {COORDINATOR_URL}/internal/notify.wechat` → 推送管理员微信（`WECHAT_ADMIN_ID`）

**微信 → 外部跟进**：微信「回复 <联系人> <内容>」→ `POST /admin/forward-note`（`{ identity|name, content }`）→ 写联系人 notes（截断 2000）+ GEO 记录（`addGeoOp({ action:'forward_note' })`）

---

## 四、涉及文件

**新建**：
- `coordinator-agent/src/notify.js` — 事件总线
- `coordinator-agent/src/intent/knowledge.js` — 项目知识索引

**修改**：
- `coordinator-agent/src/state/task-state.js` — `createTask` 增加 `meta` 字段（`{ channel, channelUser, notified }`）
- `coordinator-agent/src/coordinator.js` — `handleRequest(userMessage, meta)` 透传 meta；终态发布 `task:done`
- `coordinator-agent/src/intent/reply.js` — 系统提示注入「【项目产物现状】」
- `coordinator-agent/src/channels/wechat-ilink.js` — 命令族 + 任务完成通知 + Ambassador 联动
- `ambassador-agent/src/index.js` — 新访客微信通知 + `/admin/forward-note`

**既有（未改）**：
- `coordinator-agent/src/api/internal.js` — `POST /internal/notify.wechat`（仅 localhost 可达）

**关键常量**（可用 env 覆盖）：
| 常量 | 默认值 | 说明 |
|------|--------|------|
| `AMBASSADOR_URL` | `http://127.0.0.1:5757` | Ambassador 内部地址 |
| `PRODUCT_BASE` | `https://a-o-c.cc.cd` | 产物链接前缀 |
| `AMBASSADOR_COORDINATOR_URL` | `http://127.0.0.1:3100` | Ambassador → Coordinator 通知地址 |
| `WECHAT_ADMIN_ID` | — | 内部通知收件人（必须配置） |

---

## 五、部署记录（2026-08-25）

**服务器**: 腾讯云 4C4G `182.254.180.26`（ubuntu 用户，SSH 密钥）

| 项目 | 详情 |
|------|------|
| 部署路径 | `/opt/mirage-studio/coordinator-agent/`、`/opt/mirage-studio/ambassador-agent/` |
| PM2 进程 | `coordinator`（端口 3100）、`ambassador`（端口 5757） |
| 备份 | 服务器 `/opt/mirage-studio/.upload-backup-20260825/` |
| 上传校验 | 7 个文件 scp 上传，md5 7/7 与本地一致 |
| nginx | `coordinator`（HTTP 80）+ `mirage-studio`（HTTPS）双站点均有 `location /data/ { alias /opt/mirage-studio/data/; }` |
| 服务重启 | `pm2 restart coordinator ambassador --update-env` → 均 online |
| 日志验证 | coordinator：微信通道在线、4 Agent 注册、端口 3100；ambassador：PostgreSQL 连接、OUTREACH/PRICE 知识库加载、订单通知指向 3100 |

**语法检查**: 7 个文件 `node --check` 全部通过

---

## 六、验证清单（微信端）

1. 发送「帮助」→ 返回命令菜单
2. 发送「歌曲列表」「小说进度」「族谱 米家」「MV」「订单列表」→ 返回对应产物/进度
3. 发起创作任务（如小说更新/歌曲创作）→ WAITING 提示「完成后通知你」→ 完成后收到主动推送 + 产物链接
4. 外部访问 Ambassador 并发送首条消息 → 管理员微信收到「新访客」通知
5. 微信「回复 <联系人> <内容>」→ 工作台「大使 → 会话」中可见跟进记录

---

## 七、安全边界

- `/internal/notify.wechat` 挂载于 Internal API（仅 localhost 可达），Ambassador 通过本机回环调用
- `WECHAT_ADMIN_ID` 未配置时接口返回 400，避免通知丢失
- 知识索引仅内部消费（隐私放宽），但 LLM 提示明确禁止虚构产物
