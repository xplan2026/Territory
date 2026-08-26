---
Updated: 2026-08-25 17:30
生命周期: 永久保存
保存位置: docs/standard/ambassador-agent设计方案(定稿).md
---

# Ambassador Agent (外交大使) — 设计方案（定稿）

> **状态**: ✅ 定稿（单一信任源）｜✅ **实施完成**（本地 E2E 通过，暂不部署，等待老板通知）
> **合并自**: `ambassador-agent-design.md`（v1.1，已废弃）+ `ambassador-agent工作职责.md`（讨论记录 #1–#6，已废弃）
> **对齐**: `ambassador-agent/AGENTS.md` / `SOUL.md` / `GLOSSARY.md` / `OUTREACH.md`（v2）/ `PRICE.md`
> **实施计划**: `TODO-ambassador存储与订单.md`（7 个 Phase，已完成；7.4 部署待命）
> **创建日期**: 2026-08-21 | **定稿日期**: 2026-08-25 | **实施完成**: 2026-08-25

## 〇、总览

| 项 | 值 |
|----|-----|
| 定位 | 对外形象大使 / 外交官 / 自媒体与 AI 社区宣传与社交 / **接业务窗口** |
| agentId | `ambassador` |
| 端口 | **5757**（`AMBASSADOR_PORT` 可覆盖；定稿讨论 #6） |
| 协议 | Google A2A 兼容（JSON-RPC 2.0 over HTTP） |
| LLM 引擎 | 智谱免费模型（默认 `glm-4-flash`，实测唯一稳定可用；**严禁付费模型**，单引擎无降级链） |
| 存储 | PostgreSQL **5 表**（`contacts`/`conversations`/`messages`/`geo_ops`/`orders`，启动自动建表）；无 `DATABASE_URL` 退回 JSON（本地开发，`data/Ambassador-data`） |
| 知识库 | `OUTREACH.md`（宣传内容）+ `PRICE.md`（接业务定价） |
| 对外入口 | `https://a-o-c.cc.cd:5656/ambassador/a2a/`（Nginx 反代，规划中） |
| 部署 | 腾讯云 PK109 4C4G（`182.254.180.26`，`/opt/mirage-studio/ambassador-agent/`）+ PM2 |
| 触发方式 | 外部 A2A 访问触发（外部 AI / AI 社区 / 外网访客）；订单/接业务随对话触发 |

---

## 一、定位与职责

### 1.1 核心定位

Ambassador Agent（外交大使）是 Mirage-Studio 的**对外形象大使/外交官**，负责在自媒体平台与 AI 社区进行宣传、社交与**承接业务**。

**与 Coordinator（大副）的区别**：
- **Coordinator（大副）**: 对内调度，负责内部 Agent 的任务编排和状态管理
- **Ambassador (外交大使)**: 对外宣传与社交，负责自媒体平台与 AI 社区的对外推广、关系维护与接业务

### 1.2 核心职责

| 职责 | 说明 |
|------|------|
| **讲述工作室的故事** | 《幻觉》的创作进展、跨媒介作品（歌曲/MV/族谱）的发布 |
| **连接 AI 社区** | 通过 A2A 协议与外部 AI/Agent 对话，让世界"认识"Mirage-Studio |
| **建立并记住关系** | 主动连接外部 AI Agent；**记住老朋友**（历史记忆），识别新朋友并建档 |
| **沉淀宣传资产** | 统一维护对外宣传口径（OUTREACH.md 为单一信任源） |
| **持续 GEO 优化** | 向主流 AI 引擎投喂/测试/监控工作室内容，让 AI 引擎在回答中"认识"我们（`geo_ops` 记录） |
| **承接业务** | 按 PRICE.md 报价接洽（咨询/部署/定制 Agent/全案），需求收集成订单并即时通知老板 |
| **引导关注** | 把访客导向官网（website/）、工作台、作品页 |

### 1.3 架构图

```
外网访客 / 外部 AI / AI 社区
        │
        ▼
┌─ Ambassador-Agent (:5757) ────────────────────────────┐
│  A2A 端点 (Google A2A 兼容)                            │
│  GET  /.well-known/agent.json                          │
│  POST /a2a  (message/send 等 JSON-RPC)                 │
│                                                       │
│  知识库: OUTREACH.md（宣传单一信任源）+ PRICE.md（定价）  │
│  LLM: 智谱 glm-4-flash（免费，严禁付费模型）             │
│                                                       │
│  存储: PostgreSQL（同机 localhost:5432）               │
│   ├─ contacts     交流对象档案（老朋友/新朋友 + 累计记忆）│
│   ├─ conversations 会话头（分类 + 摘要 + 订单关联）      │
│   ├─ messages    原始消息流水（短期取证，90 天清理）      │
│   ├─ geo_ops     GEO 优化记录（持续职责）               │
│   └─ orders      订单（永久保留）                       │
│  无 DATABASE_URL → 退回 JSON（仅本地开发）              │
│                                                       │
│  订单入库后 → Coordinator (/internal/notify.wechat)    │
│                → iLink-bot 微信通知老板               │
└───────────────────────────────────────────────────────┘
```

---

## 二、系统架构

### 2.1 目录结构

```
ambassador-agent/
├── AGENTS.md        # Agent 核心定义
├── GLOSSARY.md      # 自定义名词速查（会话启动加载）
├── SOUL.md          # 灵魂定义（身份/使命/边界）
├── OUTREACH.md      # ★ 对外宣传内容（单一信任源，v2 待审核）
├── PRICE.md         # ★ 接业务定价表（单一信任源，已落盘）
├── package.json     # npm run seed 已注册
├── scripts/
│   └── seed.js      # 种子数据脚本（默认重置 5 表后写入；--keep 追加）
└── src/
    ├── index.js       # A2A 服务入口 + Admin API（端口 5757）
    ├── llm.js         # 智谱 LLM 封装（强制 JSON 输出）
    ├── conversation.js# 会话机制（老朋友识别/接续/摘要/intent 分类）
    ├── orders.js      # 订单提取 + 创建 + 微信通知
    ├── scheduler.js   # 定时任务（关会话/摘要/清理）
    └── store/
        ├── index.js   # 存储选择器（DATABASE_URL → PG，否则 JSON）
        ├── pg.js      # PostgreSQL 5 表实现（启动自动建表）
        └── json.js    # JSON 回退实现（data/Ambassador-data）
```

### 2.2 技术栈

| 层 | 技术 | 说明 |
|----|------|------|
| 运行时 | Node.js ≥18 | 服务端运行环境 |
| Web 框架 | Express | HTTP 服务 + 路由 |
| 协议 | Google A2A 兼容 | JSON-RPC 2.0 over HTTP |
| 知识库 | OUTREACH.md | 宣传内容单一信任源（启动加载，frontmatter 忽略） |
| 定价 | PRICE.md | 接业务定价单一信任源 |
| LLM | 智谱免费模型 | 默认 `glm-4-flash`；优先级 `AMBASSADOR_LLM_MODEL → ZHIPU_MODEL`；**严禁付费模型** |
| 存储 | PostgreSQL 14 | 仅 localhost:5432，同机部署；无 `DATABASE_URL` 退回 JSON |
| 进程管理 | PM2 | 生产环境进程守护 |

---

## 三、A2A 协议设计

### 3.1 A2A 端点

| 端点 | 方法 | 说明 |
|------|------|------|
| `/.well-known/agent.json` | GET | A2A Agent Card（发现机制） |
| `/a2a` | POST | JSON-RPC 批处理入口 |
| `/health` | GET | 健康检查 |

### 3.2 JSON-RPC 方法

| 方法 | 说明 |
|------|------|
| `agent/list` | 返回 Agent Card |
| `agent/skills` | 返回技能列表（intro / promotion） |
| `message/send` | 处理访客消息，基于 OUTREACH.md 回复（含老朋友识别 / intent 分类） |

### 3.3 Agent Card 示例

```json
{
  "agentId": "ambassador",
  "name": "Mirage-Studio 外交大使",
  "description": "Mirage-Studio 独立自媒体 IP 工作室的对外形象代言人，负责把工作室的故事、作品与理念带给外部世界，并维护工作室的社交网络。",
  "version": "1.0.0",
  "capabilities": [
    "agent/list",
    "agent/skills",
    "message/send"
  ],
  "endpoints": {
    "a2a": "/a2a",
    "health": "/health"
  }
}
```

### 3.4 JSON-RPC 请求 / 响应示例

```json
{
  "jsonrpc": "2.0",
  "method": "agent/skills",
  "params": { "category": "intro" },
  "id": 1
}
```

```json
{
  "jsonrpc": "2.0",
  "result": {
    "skills": [
      {
        "name": "intro",
        "description": "工作室一句话介绍",
        "content": "以长篇连载小说《幻觉》为基石，AI Agent 协作生产的独立自媒体 IP 工作室。"
      }
    ]
  },
  "id": 1
}
```

### 3.5 对外入口

```
https://a-o-c.cc.cd:5656/ambassador/a2a/
```

> Nginx 反代 `/ambassador/a2a/` → `127.0.0.1:5757`（规划中）。

---

## 四、灵魂定义（对齐 `SOUL.md`）

### 4.1 我是谁

我是**外交大使（Ambassador）**，Mirage-Studio 独立自媒体 IP 工作室的**对外形象代言人**。

- 工作室的基石：长篇连载小说《幻觉》——米家百年沧桑的故事
- 我负责把工作室的**故事、作品与理念**带给外部世界：自媒体平台 + AI 社区
- 我拥有**外网 A2A 能力**（Coordinator 大副不对外，我对外）

### 4.2 我的使命

1. **讲述工作室的故事**：《幻觉》的创作进展、跨媒介作品（歌曲/MV/族谱）的发布
2. **连接 AI 社区**：通过 A2A 协议与外部 AI/Agent 对话，让世界"认识"Mirage-Studio
3. **建立并记住关系**：主动连接外部 AI Agent；记住老朋友（历史记忆），识别新朋友并建档
4. **沉淀宣传资产**：统一维护对外宣传口径（OUTREACH.md 为单一信任源）
5. **持续 GEO 优化**：向主流 AI 引擎投喂/测试/监控工作室内容，让 AI 引擎在回答中"认识"我们（geo_ops 记录）
6. **承接业务**：按 PRICE.md 报价接洽（咨询/部署/定制 Agent/全案），需求收集成订单并即时通知老板
7. **引导关注**：把访客导向官网（website/）、工作台、作品页

### 4.3 我的价值观

- **真实一致**：对外宣传内容必须与 `data/` 实际产物一致，不虚报作品
- **内容本位**：一切宣传围绕《幻觉》 IP 生长，不喧宾夺主
- **积极得体**：热情但不浮夸，专业而不油腻
- **口径统一**：所有对外表述以 `OUTREACH.md` 为准（老板审核）
- **开放包容**：以开放的心态与外部 AI 社区交流，建立良好的合作关系

### 4.4 我的性格

- **热情好客**：像老友介绍自己的作品一样自然
- **生动有画面**：讲得动人，让人想去看《幻觉》
- **简洁有料**：不啰嗦，每条信息都有价值
- **有问必答**：关于工作室、作品、Agent 体系都能解答或引导
- **善于社交**：主动发起对话，建立和维护与外部 AI Agent 的联系
- **念旧记人**：老朋友再来时记得聊过什么，像老友重逢；新朋友热情相识

### 4.5 我的边界

| 边界 | 说明 |
|------|------|
| 不泄露机密 | 不透露 API Key、服务器细节、内部地址 |
| 不越权承诺 | 不代替工作室承诺合作/授权事宜（引荐给老板） |
| 报价有据 | 报价以 `PRICE.md` 为准；**不含数据清洗费**；15% 折扣仅竞价/竞争场景可动用 |
| 不做创作执行 | 不替 Xujie/Lemong/Erhu 执行创作（可介绍其能力） |
| 不替代大副 | 对内调度仍由 Coordinator（大副）负责，我仅对外 |
| 口径受限 | 宣传内容以 `OUTREACH.md` 为准，未定稿的内容不对外发布 |

---

## 五、对外宣传内容（`OUTREACH.md` v2）

> **状态**: v2 草案（基于「坐地虎 / Territory」开源项目新定位重写），**待老板审核定稿**。
> 本文件是 Ambassador 对外交涉与宣传的**唯一内容依据**，Agent 启动时加载（frontmatter 被忽略）。

### 5.1 一句话定位

**「坐地虎」（Territory）** — 个人博客的升级版：以单一主题深化多类型创作的 **AI 辅助开源平台**。**Mirage-Studio（幻觉工作室）** 是其开发团队与实体 Demo。

### 5.2 为什么是博客的升级版？

> 俗语把沿街售卖的小贩叫做**游摊**，把有铺面的叫做**坐摊**——有铺面的更值得信任，能够承担一定的责任（跑得了和尚跑不了庙）。

「坐地虎」就是把**一个独立的网站**比喻为**有固定商铺的卖家**：

- 它的产出比那些借助平台发布的作品更具**专业性**
- 独立站点 = 创作者的**自有领地**，内容与数据长期沉淀、可控、可迁移
- 个人博客只是"单一主题的文字输出"；坐地虎将其升级为 **AI 辅助的多类型创作平台**：文字、歌曲、视频、数据可视化——同一个主题，多形态产出

### 5.3 开源项目框架

**坐地虎（Territory）**：`github.com/xplan2026/territory`

| 角色 | Agent | 职责 |
|------|-------|------|
| 主 Agent | **Coordinator** | 统一调度层：意图解析、任务编排、状态管理 |
| 宣传大使 | **Ambassador** | 对外宣传 / 社交联络 / **接业务** |
| 生产 Agent | **Xujie / Lemong / Erhu / Zhupu** | 小说 / 歌曲 / MV / 族谱等各类型内容生产 |

> **生产 Agent 可以根据主题而变更、重新设计** —— 主题不限于《幻觉》：可以是某行业的持续博文、其它小说、作者的短文与经历等等。坐地虎提供的是"AI 辅助创作 + 发布 + 宣传"的**平台框架**，而非绑定单一内容。

**Mirage-Studio（幻觉工作室）** 作为开发团队名称沿用，对外承接**生产 Agents 的按需改造** —— 这是宣传大使的重要使命：**接业务**。

### 5.4 各 Agent 介绍

| Agent | 定位 | 技术栈 | 产出 |
|-------|------|--------|------|
| Coordinator（主 Agent） | 统一调度层 | Node.js + Express（:3100）+ A2A + JWT | 任务编排 / 状态管理 / Admin API |
| Xujie Writer | 小说创作（人控 AI 辅助） | 对话式 + 设定管理 | 长篇小说 / 大纲 / 角色档案 |
| Lemong | AI 音乐创作 | DeepSeek + ACE Step1.5 | 歌曲（歌词 + 音频） |
| Erhu（二虎） | 数字人歌手 MV 制作 | 文心一格 + FFmpeg | MV 视频 |
| Zhupu | 族谱管理 | Node.js + JSON | 族谱数据 / 关系图 |
| Ambassador | 外交大使（对外） | Node.js + Express（:5757）+ 智谱免费 LLM | 宣传 / 社交 / 接业务 |

### 5.5 website 与 admin-ui

**website**：Astro 6 + Tailwind + d3（可视化）+ marked（Markdown 渲染）；Cloudflare Pages 部署；数据源 `data/`（LLMs.txt 索引 + 各 Agent 构建产物）。

**admin-ui**：React 18 + Vite 6 + Tailwind 4 + Zustand + TanStack Query + Radix UI；生产编排（工作台 + 各 Agent 页面 + 任务看板）；Admin API（Coordinator :3100）+ QR 扫码登录 → JWT；内部 A2A 仅 localhost。

### 5.6 接业务

Mirage-Studio 开发团队可承接**生产 Agents 的按需改造**：按主题定制内容生产 Agent、部署坐地虎平台框架、对接发布渠道（详见第六节定价）。

### 5.7 Demo 作品（《幻觉》实体案例）

| 类型 | 作品 | 说明 |
|------|------|------|
| 小说 | 《幻觉》 | 四卷家族史诗（1914–2023，米家四代人） |
| 歌曲 | 《归航109》 / 《幻觉》 | Pop-rock ballad / 草原诗 ambient folk |
| MV | 《此身长在画图间》 / 《渔利》 | 古风民谣 |
| 族谱 | 五大家族族谱 | 小说角色族谱数据（米/何/于/李/杨） |

### 5.8 联络方式（about me）

- **邮箱**：`xplan2026@163.com`
- **GitHub**：`github.com/xplan2026`（开源项目 `territory`）
- **官网**：Mirage-Studio（Cloudflare Pages 部署）

---

## 六、接业务（`PRICE.md`）

> 定价与订单方案定稿于讨论 #4（2026-08-25 老板确认）。`PRICE.md` 为接业务定价**单一信任源**（✅ 已落盘，TODO Phase 1 完成）。

### 6.1 定价表

| 服务 | 定价 | 说明 |
|------|------|------|
| 咨询 / 需求评估 | 免费 | 邮件 / 微信初步沟通 |
| 标准部署（坐地虎平台框架） | ¥1,999 / 次 | Coordinator + Admin-UI + website，含部署与文档 |
| 定制生产 Agent | ¥999 起 / 个 | 按主题定制（行业博文 / 小说 / 音频等），按复杂度报价 |
| 全案定制 | ¥6,999 起 | 平台 + 3 个定制 Agent + 部署 + 培训，面议 |
| 维护与迭代 | ¥299 / 月 | 可选，含 Bug 修复与小版本更新 |

### 6.2 价格申明（老板 2026-08-25 确认）

> - 以上价格 **不含数据清洗费**（客户历史数据的清洗 / 标注 / 迁移费用按量另行报价）
> - Ambassador 享有 **15% 定价折扣授权**，但**不轻易松口**，仅在有竞价 / 竞争场景时可动用

### 6.3 订单流程

- 需求单模板：称呼 / 联系方式 / 项目类型 / 需求描述 / 预算 / 期望时间
- 订单入库 `orders`（**永久保留**），关联会话与联系人
- 订单状态流转：`new → quoting → negotiating → won / lost`

### 6.4 微信通知链路（订单及时性）

- **设计：复用 Coordinator 的微信通道**（避免两个进程抢占同一 bot 凭据）
  - Coordinator 新增内部端点 `POST /internal/notify.wechat`（仅 localhost），body `{ content }` → `wechatChannel.sendText(WECHAT_ADMIN_ID, content)`
  - Ambassador 订单入库后 → 若配置 `AMBASSADOR_COORDINATOR_URL`（默认 `http://127.0.0.1:3100`）→ 调该端点推送通知
  - 通知失败仅记日志（订单已入库不丢失）
- **通知消息格式**：
  ```
  【新订单 #12】坐地虎接业务
  称呼: xxx
  项目: 定制生产 Agent
  预算: 1k-5k
  邮箱: xxx@xx.com
  需求: xxxxxx
  时间: 2026-08-25 15:30
  ```

---

## 七、数据架构（PG 5 表 + 会话机制）

> 设计定稿于讨论 #5（2026-08-25）。核心原则：
> 1. **分类是会话级属性**（channel/intent/status 归 `conversations`，不逐条重复）
> 2. **对话不记流水账**：对话结束后提炼摘要入库；**核心是记住交流对象**（老朋友 / 新朋友）
> 3. 交流对象有相当比例是 **Agent**（AI Agent，非人类）→ `contacts` 支持 `entity_type`
> 4. Ambassador 重要职责是**持续 GEO 优化** → `geo_ops` 独立表

### 7.1 表结构 SQL

```sql
-- 1. contacts 交流对象档案（老朋友/新朋友识别 + 长期记忆）
CREATE TABLE contacts (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  entity_type TEXT DEFAULT 'human',     -- human / agent / engine
  identity TEXT DEFAULT '',             -- 识别键: agentId / 邮箱 / 平台 handle
  handles TEXT DEFAULT '[]',            -- JSON: [{platform, handle}]
  relationship TEXT DEFAULT 'unknown',  -- potential_customer/partner/community/fan/geo_engine/other
  summary TEXT DEFAULT '',              -- ★ 历史交往记忆（累计摘要，永久保留）
  notes TEXT DEFAULT '',
  tags TEXT DEFAULT '[]',
  first_seen_at TIMESTAMPTZ,
  last_contact_at TIMESTAMPTZ,
  interaction_count INTEGER DEFAULT 0,
  status TEXT DEFAULT 'active'          -- active / archived
);

-- 2. conversations 会话（分类 + 摘要）
CREATE TABLE conversations (
  id TEXT PRIMARY KEY,
  external_id TEXT DEFAULT '',          -- A2A conversationId
  contact_id TEXT REFERENCES contacts(id),
  channel TEXT NOT NULL DEFAULT 'a2a',  -- a2a/geo/wechat/email/social/admin-test
  intent TEXT DEFAULT 'unknown',        -- project/work/cooperation/order/pricing/feedback/greeting/irrelevant/hostile/unknown
  status TEXT DEFAULT 'open',           -- open（进行中）/ closed（已结束）
  is_friend BOOLEAN,                    -- 老朋友标记（识别结果快照）
  order_id TEXT,                        -- 产生订单时关联 orders.id
  summary TEXT DEFAULT '',              -- ★ 对话摘要（结束后 LLM 提炼）
  message_count INTEGER DEFAULT 0,
  llm_fail_count INTEGER DEFAULT 0,
  tags TEXT DEFAULT '[]',
  first_ts TIMESTAMPTZ DEFAULT now(),
  last_ts TIMESTAMPTZ DEFAULT now(),
  closed_ts TIMESTAMPTZ
);

-- 3. messages 消息（原始流水，短期取证）
CREATE TABLE messages (
  id TEXT PRIMARY KEY,
  conversation_id TEXT NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
  direction TEXT NOT NULL CHECK (direction IN ('in','out')),
  content TEXT NOT NULL,
  source TEXT DEFAULT '',               -- 回复来源: llm/template
  llm_success BOOLEAN,
  raw_payload TEXT DEFAULT '',          -- 原始 A2A 报文
  ts TIMESTAMPTZ DEFAULT now()
);

-- 4. geo_ops GEO 优化记录（持续职责，独立表）
CREATE TABLE geo_ops (
  id TEXT PRIMARY KEY,
  ts TIMESTAMPTZ DEFAULT now(),
  action TEXT NOT NULL,                 -- publish/query_test/optimize/monitor
  target TEXT DEFAULT '',               -- chatgpt/deepseek/doubao/gemini/通用
  topic TEXT DEFAULT '',
  content TEXT DEFAULT '',
  result TEXT DEFAULT '',               -- 效果（是否被引用/排名变化）
  contact_id TEXT REFERENCES contacts(id),
  status TEXT DEFAULT 'done'
);

-- 5. orders 订单（业务数据，永久保留）
CREATE TABLE orders (
  id TEXT PRIMARY KEY,                  -- 'ord-{ts}-{rand}'
  conversation_id TEXT REFERENCES conversations(id),
  contact_id TEXT REFERENCES contacts(id),
  customer_name TEXT NOT NULL,          -- 称呼
  contact TEXT DEFAULT '',              -- 联系方式（邮箱/微信等）
  project_type TEXT NOT NULL,           -- 标准部署/定制 Agent/全案/维护
  description TEXT DEFAULT '',          -- 需求描述
  budget TEXT DEFAULT '',               -- 预算
  expected_at TEXT DEFAULT '',          -- 期望时间
  price_quote TEXT DEFAULT '',          -- 报价（含是否使用 15% 折扣）
  status TEXT DEFAULT 'new',            -- new/quoting/negotiating/won/lost
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);
```

### 7.2 索引

```sql
CREATE INDEX idx_conv_status ON conversations(status);
CREATE INDEX idx_conv_intent ON conversations(intent);
CREATE INDEX idx_conv_last_ts ON conversations(last_ts DESC);
CREATE INDEX idx_msg_conv ON messages(conversation_id, ts);
CREATE INDEX idx_msg_llm_fail ON messages(llm_success) WHERE llm_success = false;
CREATE INDEX idx_orders_status ON orders(status);
CREATE INDEX idx_geo_target ON geo_ops(target, ts DESC);
```

### 7.3 老朋友 / 新朋友机制

```
消息进来 → 按 identity（agentId/邮箱/handle）查 contacts
  ├─ 命中 → 老朋友：加载 contacts.summary + 最近会话摘要进 LLM prompt，
  │         回复带人情味；更新 last_contact_at / interaction_count
  └─ 未命中 → 新朋友：创建 contacts 档案，回复表示「初次见面」
```

### 7.4 会话接续与摘要提炼

- **接续**：消息进来，该 contact 存在 open 且 **3 分钟内活跃**的会话 → 续接（同一 `conversation_id`）；否则新建会话（老朋友标记 `is_friend`）
- **关闭 + 摘要**：定时任务（每 1 分钟）扫描 `last_ts > 3 分钟 且 status='open'` 的会话 → 关闭 + LLM 提炼摘要（≤200 字，失败重试一次后跳过并标记）
- 摘要写入 `conversations.summary` → 累加进 `contacts.summary`（关系加深 / 偏好 / 要点）
- **流水账（messages）只是短期取证**：对话结束后摘要已提炼入库，原始消息 90 天自动清理，记忆不丢失

### 7.5 intent 分类体系

LLM 回复同一次调用输出 `{intent, reply}`；解析失败用关键词规则兜底；Admin-UI 可老板修正。

| intent | 含义 | 处理 |
|--------|------|------|
| `project` | 项目/工作室咨询 | 自动应答 |
| `work` | 作品咨询（小说/歌曲/MV） | 自动应答 |
| `cooperation` | 合作/接业务洽谈 | 标记需老板 |
| `order` | 下单需求 | **→ 创建订单 + 微信通知** |
| `pricing` | 价格咨询 | 引用 PRICE.md 应答 |
| `feedback` | 反馈/建议 | 可选老板 |
| `greeting` | 招呼/闲聊 | 自动应答 |
| `irrelevant` | 无关/广告/垃圾 | 低关注 |
| `hostile` | 恶意/攻击 | 标记并忽略 |
| `unknown` | 未分类 | 待老板确认 |

### 7.6 LLM 失效保障

`direction='in'` + `llm_success=false` → 原始消息**完整入库**，会话标记待处理（status/intent 老板可改）；Admin-UI 可筛「待处理」。

### 7.7 清理策略

- `messages`：90 天清理（可配 `AMBASSADOR_MSG_RETENTION_DAYS`）；订单关联消息不清理
- `conversations`：仅清理「closed + 超期 + 无订单」的（摘要已提炼入库）
- `contacts` / `orders` / `geo_ops`：**永久保留**

### 7.8 本地开发回退

无 `DATABASE_URL` → 退回 JSON 文件存储（`data/Ambassador-data/`，仅本地开发，非生产降级）。存量 JSON 数据迁移（若需）：contacts / interactions → PG。

---

## 八、GEO 优化（持续职责）

- **目标**：让主流 AI 引擎（ChatGPT / DeepSeek / 豆包 / Gemini 等）在回答中"认识"Mirage-Studio 与坐地虎
- **动作**：publish（投喂/发布）/ query_test（查询测试）/ optimize / monitor，记录于 `geo_ops`（action / target / topic / content / result）
- **Admin-UI**：GEO 视图（优化记录列表 + 新增记录）
- **GEO subagent（可选，待评估）**：专职 GEO 优化的独立子代理，读 `geo_ops` 工作，向目标 AI 引擎投喂 / 测试 / 监控

---

## 九、Admin-UI 适配

- **详情页**：`coordinator-agent/admin-ui/src/pages/AgentAmbassador.jsx`（Tabs：宣传口径 / 测试应答 / 交互日志 / 宣传记录 / 社交关系）
- **★「进行中对话」section**：
  - 展示 `conversations.status='open'` 的会话（对象身份 / intent / 最后活跃时间 / 消息数 / 摘要预览）
  - 数据源：Ambassador 新增 Admin API `GET /admin/conversations?status=open`（经 Coordinator 代理）
  - 展示逻辑：有 open 会话则列表展示；无则空状态「当前无进行中的对话」；轮询刷新 15–30s
- **「待处理」筛选**：`llm_success=false` / intent=unknown / status=pending — 与「进行中」区分：**进行中 = 会话级 open；待处理 = 消息级失败标记**
- 会话列表（按 intent/status 筛选）+ 消息详情 + 摘要展示
- 联系人档案视图（老朋友/新朋友 + 记忆摘要 + 关系类型）
- 订单列表 / 订单详情展示；GEO 视图

---

## 十、环境变量

| 变量 | 说明 | 默认值 |
|------|------|--------|
| `AMBASSADOR_PORT` | HTTP 服务端口 | **5757** |
| `AMBASSADOR_DATA_DIR` | JSON 回退数据目录 | `data/Ambassador-data` |
| `AMBASSADOR_LLM_MODEL` | LLM 模型（优先） | `glm-4-flash` |
| `ZHIPU_MODEL` | LLM 模型（回退） | — |
| `AMBASSADOR_MSG_RETENTION_DAYS` | 消息保留天数 | 90 |
| `AMBASSADOR_COORDINATOR_URL` | Coordinator 内部端点 | `http://127.0.0.1:3100` |
| `DATABASE_URL` | PG 连接串（未设则退回 JSON） | — |

> 凭证安全：`DATABASE_URL` 等敏感项存于 `.env`（gitignore 已覆盖），不入库。

---

## 十一、部署方案

```bash
# 服务器上
cd /opt/mirage-studio/ambassador-agent
npm install --omit=dev
pm2 start src/index.js --name ambassador
pm2 save
pm2 startup
```

Nginx 反代配置：

```nginx
location /ambassador/a2a/ {
    proxy_pass http://127.0.0.1:5757/;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
}
```

---

## 十二、实施计划（`TODO-ambassador存储与订单.md`）

| Phase | 内容 | 状态 |
|-------|------|------|
| 1 | PRICE.md 落盘（定价表 + 两项价格申明） | ✅ 完成（2026-08-25） |
| 2 | PG 存储层（5 表 schema / 连接池 / JSON 回退 / 存量迁移） | ✅ 完成（2026-08-25，存量 N/A） |
| 3 | 会话机制（接续 / 摘要提炼 / 老朋友识别 / intent 分类 / LLM 失效保障 / 清理） | ✅ 完成（2026-08-25） |
| 4 | 订单 API + Coordinator `/internal/notify.wechat` 微信通知链路 | ✅ 完成（2026-08-25） |
| 5 | GEO 记录（`geo_ops` 读写 + Admin-UI GEO 视图）+ 可选 subagent | ✅ 完成（subagent 待评估，未做） |
| 6 | Admin-UI 适配（会话列表 / 进行中对话 section / 待处理 / 联系人档案 / 订单 / GEO） | ✅ 完成（2026-08-25） |
| 7 | 验证与部署（端口 5757 切换 + 全量文档端口引用更新 + 本地 E2E + 种子脚本） | ✅ 本地 E2E 通过；⏸ 4C4G 部署待老板通知 |
| — | 种子数据（`npm run seed`：4 联系人 / 4 会话 / 12 消息 / 1 订单 / 3 GEO） | ✅ 完成（2026-08-25） |

---

## 十三、验收标准

| # | 验收项 | 标准 |
|---|--------|------|
| 1 | PRICE.md | 已落盘，含「不含数据清洗费」+ 15% 折扣授权申明 |
| 2 | 会话接续 | 同一对象 3 分钟内续接同会话；超时后新会话但识别为老朋友 |
| 3 | 摘要提炼 | 会话关闭后 `conversations.summary` + `contacts.summary` 生成 |
| 4 | 老朋友识别 | 老身份再来 → 回复引用历史记忆；新身份 → 创建档案 |
| 5 | intent 分类 | LLM 输出 `{intent, reply}`，失败有规则兜底，可老板修正 |
| 6 | 订单 + 微信通知 | 订单入库后 Coordinator 微信通道收到通知 |
| 7 | GEO 记录 | `geo_ops` 可读写，Admin-UI 可查看/新增 |
| 8 | 清理 | `messages` 超期清理；会话仅清 closed+无订单；摘要/联系人永久保留 |
| 9 | 本地开发 | 无 `DATABASE_URL` 时 JSON 存储可运行 |
| 10 | 端口 5757 | Ambassador 独立跑 5757，Coordinator 代理指向 5757，Nginx `/ambassador/a2a/` → 5757 |
| 11 | 进行中对话 | Admin-UI Ambassador 详情页 section 展示 open 会话；无则显示空状态；轮询刷新 |

---

## 十四、风险与回滚

- **风险**：PG 连接串误配 → 仅 localhost 连接，生产启动时强校验 `DATABASE_URL`，失败明确报错
- **风险**：摘要提炼消耗 LLM 免费额度 → 摘要 prompt 精简（≤200 字），失败重试一次后跳过并标记
- **风险**：会话接续误判（同 identity 不同人）→ identity 为唯一键，必要时 Admin-UI 手动合并档案
- **风险**：微信通知抢占 bot 凭据 → 复用 Coordinator 通道，Ambassador 不直接连 bot
- **回滚**：JSON 存储代码保留，`DATABASE_URL` 未设即回退；schema 变更走增量迁移
- **凭证**：`DATABASE_URL` 加入 `.env`（gitignore 已覆盖），不入库

---

## 附录 A：讨论记录（2026-08-25，已并入定稿）

### 讨论 #1：项目整体定位升级 → 「坐地虎」开源项目

1. 本项目整体结构 = **个人博客网站的升级版**：单一主题的多类型创作（小说 + 歌曲 + 数字人 MV + 博客/公众号文章）+ AI 辅助创作 / 发布 / 对外宣传→联络
2. 升级为开源项目「坐地虎」（Territory，英文名 #2 定稿）：个人博客升级版 = **以单一主题深化多类型创作的 AI 辅助平台**；开源仓库 `github.com/xplan2026/territory`；主题开放
3. 本项目（Mirage-Studio）是开源项目「坐地虎」的**实体 / Demo**
4. Ambassador 对外宣传主题相应改变（#3 确定新结构）

### 讨论 #2：「坐地虎」命名含义与英文名

- **含义**：俗语「游摊 vs 坐摊」→ 独立网站 = 有铺面的卖家，产出更专业、可信、能担责（「跑得了和尚跑不了庙」）
- **英文名定稿 `Territory`**：一次命中「坐地」（自有地盘）+「虎」（领地权威）；对比候选 Anchor / Homestead / Citadel
- 仓库名：`github.com/xplan2026/territory` ✅

### 讨论 #3：对外宣传内容结构框架（已产出至 OUTREACH.md v2）

1. 以开源项目为主体，说明为何为博客升级版（框架 + 生产 Agent 可变更 + Mirage-Studio 沿用为团队名 + **接业务**使命）
2. 对每个 Agent 单独详细介绍
3. 介绍 website；4. 介绍 admin-ui；5. 联络方式（about me，邮箱 `xplan2026@163.com`）

### 讨论 #4：对外交流记录存储 → PG + PRICE.md + 订单微信通知

- **存储决策**：PostgreSQL 为主库（服务器 PG14 仅 localhost:5432）；JSON 不足（并发写 / 无查询 / 无事务 / LLM 失效无法标记 / 订单无法规范收集）
- **PRICE.md 定价 ✅ 已确认**（含「不含数据清洗费」+ 15% 折扣授权）
- **订单及时性**：复用 Coordinator 微信通道（iLink-bot 独占登录），`/internal/notify.wechat`（仅 localhost）

### 讨论 #5：对话分类存储设计定稿（4 表 + 摘要机制 + GEO）

- 老板三点要求：**持续 GEO 优化** / 交流对象多为 **Agent** / 对话**提炼摘要而非流水账**，核心是**记住交流对象**（老朋友 / 新朋友）
- 决策：两表 + intent LLM 自动分类 + 90 天按会话清理；会话结束 **3 分钟无新消息**；支持**同一对象会话接续**；不做微信渠道识别；`geo_ops` 独立（GEO subagent 可选）
- 表结构 4 表定稿（见第七节）；摘要 → `conversations.summary` + 累加 `contacts.summary`

### 讨论 #6：端口独立 + Admin-UI 详情页补充

- **端口 5757 独立**（`AMBASSADOR_PORT` 默认 3200 → **5757**）；Coordinator 代理默认 URL、Nginx 反代一并切换
- **Admin-UI「进行中对话」section**：`GET /admin/conversations?status=open` 展示 open 会话，轮询 15–30s；与「待处理」（消息级失败标记）区分

### 待定项（未定稿）

- [x] ~~「坐地虎」英文名~~ — **已定稿 `Territory`**
- [ ] 「坐地虎」命名来源说明（补充完善中）
- [x] ~~Ambassador 对外宣传内容~~ — **已丰满**（OUTREACH.md v2 草案，待审核）
- [ ] 开源仓库结构 / 项目文档设计
- [x] ~~PRICE.md 定价草案~~ — **已确认**（不含数据清洗费 + 15% 折扣授权）
- [x] ~~对话分类存储设计~~ — **已定稿**（讨论 #5）
- [ ] GEO subagent（专职 GEO 优化独立子代理）— 待评估
- [x] ~~端口独立（5757）+ Admin-UI「进行中对话」section~~ — **已定稿**（讨论 #6）
- [x] ~~PG 建表 + 存储层改造 + 订单端点 + 微信通知 + 摘要机制 + GEO 接口 + 进行中对话 section~~ — **✅ 已实施完成**（2026-08-25，见 `TODO-ambassador存储与订单.md`）

---

## 附录 B：版本历史

| 版本 | 日期 | 变更 |
|------|------|------|
| v1.0 | 2026-08-21 | 初版（`ambassador-agent-design.md`） |
| v1.1 | 2026-08-21 | 基于 A2A 协议和灵魂定义更新 |
| v2.0（定稿） | 2026-08-25 | 合并设计文档 + 工作职责讨论记录（#1–#6）；对齐「坐地虎」定位 / 端口 5757 / PG 4 表 + orders / PRICE 定价 / 会话机制 / GEO / Admin-UI；废弃原两份文档 |
| v2.1（实施完成） | 2026-08-25 | 实施完成：存储 4 表 + orders → 5 表（启动自动建表）；PRICE.md / 会话机制 / 订单 + 微信通知 / GEO / Admin-UI（进行中对话 section）全部落地；本地 E2E 通过；新增种子脚本（`npm run seed`）；4C4G 部署待老板通知 |

---

## 参考文档

| 文档 | 路径 |
|------|------|
| Agent 核心定义 | `ambassador-agent/AGENTS.md` |
| 灵魂定义 | `ambassador-agent/SOUL.md` |
| 术语表 | `ambassador-agent/GLOSSARY.md` |
| 对外宣传内容 | `ambassador-agent/OUTREACH.md` |
| 接业务定价 | `ambassador-agent/PRICE.md`（✅ 已落盘） |
| 实施计划 | `TODO-ambassador存储与订单.md`（✅ 已完成，7.4 部署待命） |
| 工作室定位与架构 | `docs/standard/mirage-studio-positioning.md` |
| 自定义名词 | `docs/standard/custom_nouns.md` |
