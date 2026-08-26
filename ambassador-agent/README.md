---
Updated: 2026-08-25 16:00
生命周期: 永久保存
保存位置: ambassador-agent/README.md
---

# Ambassador Agent（宣传大使 / 外交官）

> Mirage-Studio 的**对外形象大使**：面向自媒体平台与 AI 社区，宣传「坐地虎」（Territory）开源项目并**承接业务**。已部署于 4C4G 服务器（`:5757`）。

## 目录

- [1. 一句话定位](#1-一句话定位)
- [2. 部署与访问概览](#2-部署与访问概览)
- [3. 它如何工作（核心链路）](#3-它如何工作核心链路)
- [4. 如何自动执行 GEO 优化？](#4-如何自动执行-geo-优化)
- [5. 如何主动实现向外界宣传？](#5-如何主动实现向外界宣传)
- [6. 外部如何访问到它？](#6-外部如何访问到它)
- [7. 端点清单](#7-端点清单)
- [8. 存储结构](#8-存储结构)
- [9. 常用运维命令](#9-常用运维命令)
- [10. 与 Coordinator / Admin-UI 的关系](#10-与-coordinator--admin-ui-的关系)

---

## 1. 一句话定位

面向外网（自媒体平台 + AI 社区）的 **Google A2A 兼容 Agent**，以 `OUTREACH.md` 为宣传内容单一信任源，以 `PRICE.md` 为定价依据，负责：

- **对外宣传**「坐地虎 / Territory」开源项目与 Mirage-Studio 作品
- **社交关系维护**（老朋友识别 / 会话接续 / 联系人档案）
- **承接业务**（订单识别 → 入库 → 微信通知）

> 宣传内容口径的**唯一依据**是 `OUTREACH.md`，修改宣传内容请先更新该文件（当前 v2 草案待老板审核定稿）。

## 2. 部署与访问概览

| 项目 | 值 |
|------|-----|
| 部署位置 | 腾讯云 4C4G（`182.254.180.26`），PM2 进程 `ambassador-agent` |
| 监听端口 | `5757`（环境变量 `AMBASSADOR_PORT` 可覆盖） |
| 对外域名 | `https://a-o-c.cc.cd:5656`（nginx `/ambassador/` → `127.0.0.1:5757`） |
| Agent Card | `https://a-o-c.cc.cd:5656/ambassador/.well-known/agent.json` |
| A2A 入口 | `https://a-o-c.cc.cd:5656/ambassador/a2a/` |
| 存储 | PostgreSQL 5 表；无 `DATABASE_URL` 时自动退回本地 JSON（开发模式） |
| LLM | 智谱免费模型（默认 `glm-4-flash`），无 Key 时模板兜底 |
| 注册 | 已登记于 `coordinator-agent/REGISTER.md`（对外 Agent，不参与内部调度，不进 `agent-card.js`） |

## 3. 它如何工作（核心链路）

```
外部 A2A 客户端 / Admin-UI 测试
        │  POST message/send
        ▼
   Express (:5757)
        │  ① extractIdentity —— 从 A2A payload 提取身份（sender/name/identity）
        ▼
   conversation.js 会话链路
        │  ② 老朋友识别（contacts.identity 唯一键）
        │  ③ 3 分钟内同身份 → 接续会话；否则新会话（老朋友则引用历史记忆）
        │  ④ LLM 一次调用输出 { intent, reply }（智谱 glm-4-flash）
        │     · intent ∈ { intro | promotion | business | order | smalltalk | unknown }
        │     · LLM 失败 → 规则/模板兜底
        ▼
   orders.js 订单检测
        │  ⑤ intent=order 或文本像下单 → 建订单（orders 表）
        │  ⑥ 微信通知：POST Coordinator /internal/notify.wechat（仅 localhost）
        ▼
   scheduler.js 定时任务（每分钟）
        │  ⑦ 会话 3 分钟无新消息 → 关闭 + 摘要提炼（conversations.summary + contacts.summary）
        │  ⑧ 消息超期清理（默认 90 天）；摘要/联系人永久保留
        ▼
   PostgreSQL 5 表（contacts / conversations / messages / geo_ops / orders）
```

**应答知识库**（启动时加载，去 frontmatter）：

| 文件 | 用途 |
|------|------|
| `OUTREACH.md` | 对外宣传内容（定位 / 项目框架 / Agent 详情 / 接业务 / FAQ） |
| `SOUL.md` | 大使身份与人格设定 |
| `PRICE.md` | 业务定价 |

## 4. 如何自动执行 GEO 优化？

> **结论：GEO 的"记录"已自动化，GEO 的"自动执行"为规划中（人控模式）。**

### 已实现（自动记录）

- **`geo_ops` 表** + Admin API：`GET /admin/geo-ops`（列表）、`POST /admin/geo-ops`（新增记录）
  - 字段：`action`（必填）/ `target` / `topic` / `content` / `result` / `contact_id` / `status`
- **Admin-UI GEO 视图**：优化记录列表 + 手动新增记录（工作台 → 对外 → Ambassador → GEO 优化 Tab）

### 当前工作流（人控）

```
老板（或外部观察）在 AI 引擎 / 搜索引擎上执行优化动作
  （投喂内容、调整描述、观测收录与排名）
        │
        ▼
在 Admin-UI「GEO 优化」Tab 手动登记
  action / target / topic / content / result
        │
        ▼
入库 geo_ops —— 形成可追溯的优化台账
```

### 规划中（未实现）

- **GEO subagent（TODO 5.3，暂缓待评估）**：专职 GEO 优化的独立子代理，读取 `geo_ops` 工作，实现**自动投喂 → 自动观测 → 自动记录**的闭环。
- 当前无内置定时任务主动执行 GEO 动作，如需自动化可在 `scheduler.js` 中扩展定时任务。

## 5. 如何主动实现向外界宣传？

> **结论：当前是"被动应答 + 主动记录"模式；真正的主动外呼（定时向外部平台/社区推送）未内置。**

### 已实现

1. **被动宣传（A2A 应答）**：任何外部 Agent / 客户端通过 `message/send` 发来消息，大使基于 `OUTREACH.md` 用 LLM 生成宣传性回复（自我介绍、项目介绍、接业务引导）。
2. **宣传动作台账（Admin-UI 手动登记）**：
   - `POST /admin/records`（platform / type / content / result）→ 写入 `data/Ambassador-data/outreach-records.json`（最多 1000 条）
   - `POST /admin/geo-ops` → 写入 `geo_ops` 表（GEO 优化台账）
3. **被发现机制（Agent Card 公开展示）**：`/.well-known/agent.json` 公开可访问，供外部 A2A 客户端发现并调用——这是当前"主动吸引外部来问"的主要手段。
4. **测试链路**：`POST /admin/test-send` 可在 Admin-UI / 本地走完整会话链路验证宣传应答效果。

### 规划中（未实现）

- 定时主动外呼（如：定期向已登记联系人 / 外部平台推送宣传内容）——当前 scheduler 仅做会话关闭/摘要/清理，**无主动外呼任务**。
- 如需主动宣传，可扩展 scheduler.js 增加推送任务，或由老板在 Admin-UI 登记宣传动作后，再通过其他通道（公众号 / 短视频 / 社区发帖）落地。

## 6. 外部如何访问到它？

外部访问全部走 **nginx → Ambassador(:5757)** 一条链路，入口有两个：

### 6.1 Agent Card（发现机制）

```
GET https://a-o-c.cc.cd:5656/ambassador/.well-known/agent.json
```

返回 A2A Agent Card（name / description / url / skills / capabilities），外部客户端据此发现大使能力：

| Skill ID | 名称 | 触发标签 |
|----------|------|----------|
| `intro` | 项目介绍 | intro / mirage-studio / 幻觉 |
| `promotion` | 对外宣传 | promotion / social / ai-community |
| `business` | 接业务 | business / price / deployment / custom-agent |

### 6.2 A2A JSON-RPC 入口

```
POST https://a-o-c.cc.cd:5656/ambassador/a2a/
Content-Type: application/json
```

| 方法 | 说明 |
|------|------|
| `agent/list` | 获取 Agent Card 列表 |
| `agent/skills` | 获取技能列表 |
| `message/send` | 发送消息（走完整会话链路，返回智能回复） |

`message/send` 请求示例：

```json
{
  "jsonrpc": "2.0",
  "id": "1",
  "method": "message/send",
  "params": {
    "message": {
      "role": "user",
      "parts": [{ "text": "你们是做什么的？" }],
      "conversationId": "ext-001",
      "sender": { "name": "访客甲" }
    }
  }
}
```

### 6.3 访问链路图

```
外部 A2A 客户端
   │  https://a-o-c.cc.cd:5656/ambassador/*
   ▼
nginx（a-o-c.cc.cd:5656，443/SSL）
   │  location /ambassador/ → 127.0.0.1:5757（去掉 /ambassador 前缀）
   ▼
Ambassador Express (:5757)
   ├── /.well-known/agent.json   （发现）
   ├── /a2a                      （A2A JSON-RPC）
   └── /health                   （健康检查）

管理员访问（内部）：
   Admin-UI → Coordinator /admin/ambassador/*（JWT 认证）
   → Coordinator 代理 → http://127.0.0.1:5757/admin/*
   （代理时带 X-Ambassador-Admin token；Admin API 仅 localhost / token 可达）
```

## 7. 端点清单

| 端点 | 方法 | 访问级别 | 说明 |
|------|------|----------|------|
| `/.well-known/agent.json` | GET | 公开 | A2A Agent Card（发现） |
| `/a2a` | POST | 公开 | A2A JSON-RPC（agent/list / agent/skills / message/send） |
| `/health` | GET | 公开 | 健康检查（状态 / 版本 / LLM / 知识库 / 存储模式） |
| `/admin/status` | GET | localhost/token | 服务状态（数据统计） |
| `/admin/outreach` | GET/PUT | localhost/token | OUTREACH.md 读写 |
| `/admin/conversations` | GET | localhost/token | 会话列表（status/intent 筛选） |
| `/admin/conversations/:id` | GET | localhost/token | 会话详情（含消息） |
| `/admin/conversations/:id/intent` | POST | localhost/token | 老板修正 intent/status |
| `/admin/orders` | GET | localhost/token | 订单列表 |
| `/admin/geo-ops` | GET/POST | localhost/token | GEO 优化记录 |
| `/admin/contacts` | GET/POST | localhost/token | 交流对象档案 |
| `/admin/interactions` | GET | localhost/token | 最近交互日志（兼容） |
| `/admin/records` | GET/POST | localhost/token | 宣传记录（兼容，独立 JSON 文件） |
| `/admin/test-send` | POST | localhost/token | 测试消息（走完整会话链路） |

> Admin 鉴权：本地请求（127.0.0.1）直接放行；远程请求需携带 `X-Ambassador-Admin` 头（`AMBASSADOR_ADMIN_TOKEN`）。Coordinator 代理时自动附加该头。

## 8. 存储结构

PostgreSQL 5 表（`DATABASE_URL` 未设时退回 JSON 存储）：

| 表 | 用途 | 生命周期 |
|----|------|----------|
| `contacts` | 交流对象档案（老朋友/新朋友，identity 唯一键） | 永久 |
| `conversations` | 会话（status/intent/summary/contact_id） | 仅 closed 且无订单的会话可清理 |
| `messages` | 消息流水（保留 90 天） | 超期清理 |
| `geo_ops` | GEO 优化记录 | 永久 |
| `orders` | 业务订单（含微信通知状态） | 永久 |

## 9. 常用运维命令

```bash
# 本地开发（无 DATABASE_URL → JSON 存储）
cd ambassador-agent && npm start

# 种子数据（先重置 5 表再写入；--keep 追加）
npm run seed

# 服务器（PM2）
pm2 restart ambassador-agent        # 重启
pm2 logs ambassador-agent           # 日志
curl http://127.0.0.1:5757/health   # 健康检查
```

## 10. 与 Coordinator / Admin-UI 的关系

- **注册**：已登记于 `coordinator-agent/REGISTER.md`（对外 Agent 表）。因不参与内部任务调度，**不进 `agent-card.js`**，无需适配器。
- **对外 A2A**：由 Ambassador 独立承接（Coordinator 自 2026-08-12 起不再对外暴露 A2A）。
- **Admin-UI**：工作台 → 对外 → **Ambassador 宣传** 页面（会话记录 / 进行中对话 / 联系人档案 / 订单 / GEO 优化），所有数据经 Coordinator `/admin/ambassador/*` 代理获取。
- **微信通知**：订单通知复用 Coordinator 微信通道（`/internal/notify.wechat`），Ambassador 不直接连接 bot。
