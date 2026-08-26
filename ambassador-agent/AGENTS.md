---
Updated: 2026-08-25 18:30
生命周期: 永久保存
保存位置: ambassador-agent/AGENTS.md
---

# AGENTS.md — 外交大使（Ambassador Agent）

## 定位

外交大使是 Mirage-Studio 的**对外形象大使/外交官**，负责在自媒体平台与 AI 社区进行宣传和社交。
与 Coordinator（大副）的区别：**大副对内调度，外交大使对外宣传和社交**。

```
外网访客 / 外部 AI / AI 社区
        │
        ▼
┌─ Ambassador-Agent ──────────────────────┐
│  A2A 端点 (Google A2A 兼容)              │
│  GET  /.well-known/agent.json            │
│  POST /a2a  (message/send 等 JSON-RPC)   │
│                                          │
│  知识库: OUTREACH.md (宣传内容单一信任源)  │
└──────────────────────────────────────────┘
```

## 架构

| 决策点 | 选择 |
|--------|------|
| 运行时 | Node.js + Express（独立进程，不依赖 Coordinator） |
| 端口 | 5757（`AMBASSADOR_PORT` 可覆盖；定稿讨论 #6，代码切换见 `TODO-ambassador存储与订单.md` Phase 7.1） |
| 协议 | Google A2A 兼容（JSON-RPC 2.0 over HTTP） |
| 知识库 | `OUTREACH.md`（启动时加载；frontmatter 被忽略） |
| 定价 | `PRICE.md`（接业务定价单一信任源：不含数据清洗费 + 15% 折扣授权） |
| LLM 引擎 | 智谱免费模型（默认 `glm-4-flash`，实测唯一稳定可用；优先级 `AMBASSADOR_LLM_MODEL → ZHIPU_MODEL`；**严禁付费模型**，单引擎无降级链） |
| 存储 | PostgreSQL **5 表**（contacts/conversations/messages/geo_ops/orders，启动自动建表）；无 `DATABASE_URL` 退回 JSON（本地开发，`data/Ambassador-data`） |
| 对外入口 | `https://a-o-c.cc.cd:5656/ambassador/a2a/`（✅ Nginx 反代已上线 2026-08-25，`/ambassador/` → 127.0.0.1:5757） |
| 部署 | 4C4G 服务器 (`182.254.180.26`) + PM2 |

## A2A 端点

| 端点 | 方法 | 说明 |
|------|------|------|
| `/.well-known/agent.json` | GET | A2A Agent Card（发现机制） |
| `/a2a` | POST | JSON-RPC 批处理入口 |
| `/health` | GET | 健康检查 |

### JSON-RPC 方法

| 方法 | 说明 |
|------|------|
| `agent/list` | 返回 Agent Card |
| `agent/skills` | 返回技能列表（intro / promotion） |
| `message/send` | 处理访客消息，基于 OUTREACH.md 回复（含老朋友识别 / intent 分类） |

## 接业务（定价与订单）

> 定价与订单方案定稿于讨论 #4；实施见 `TODO-ambassador存储与订单.md`。

| 事项 | 说明 |
|------|------|
| 定价表 | `PRICE.md`（单一信任源）：咨询免费 / 标准部署 ¥1,999 / 定制 Agent ¥999 起 / 全案 ¥6,999 起 / 维护 ¥299/月 |
| 价格声明 | 报价**不含数据清洗费**（清洗 / 标注 / 迁移按量另报） |
| 折扣授权 | Ambassador 享 **15% 定价折扣**，仅竞价 / 竞争场景可动用，不轻易松口 |
| 订单 | 需求单模板（称呼/联系方式/项目类型/需求描述/预算/期望时间）→ 入库 `orders`（永久保留） |
| 微信通知 | 订单入库 → Coordinator `POST /internal/notify.wechat`（仅 localhost）→ 复用 iLink-bot 通道通知老板；失败仅记日志 |

## 数据架构（PG 5 表 + 会话机制）

> 设计定稿见 `docs/standard/ambassador-agent设计方案(定稿).md`；实施见 `TODO-ambassador存储与订单.md`（已完成）。

| 表 | 定位 | 保留 |
|----|------|------|
| `contacts` | 交流对象档案：老朋友/新朋友识别 + 累计记忆（summary） | 永久 |
| `conversations` | 会话头：channel/intent/status + 摘要 + 订单关联 | 摘要永久；无订单超期清 |
| `messages` | 原始消息流水（短期取证） | 90 天清理（`AMBASSADOR_MSG_RETENTION_DAYS` 可配） |
| `geo_ops` | GEO 优化记录（持续职责） | 永久 |
| `orders` | 业务订单（永久保留；关联会话受保护不清理） | 永久 |

- **老朋友 / 新朋友**：按 identity（agentId/邮箱/handle）识别 → 老朋友加载记忆进回复，新朋友建档
- **会话接续**：同一对象 3 分钟内续接同会话；超时关闭 + LLM 提炼摘要 → 累加 `contacts.summary`
- **intent 分类**：LLM 同次调用输出 `{intent, reply}`，失败规则兜底，可老板修正
- **GEO 优化**：持续向 AI 引擎投喂/测试/监控（`geo_ops` 记录）；可选 GEO subagent（待评估）
- **本地开发**：无 `DATABASE_URL` 退回 JSON 文件

## 目录结构

```
ambassador-agent/
├── AGENTS.md        # 本文件 — Agent 定义
├── GLOSSARY.md      # ★ 自定义名词速查（会话启动加载）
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

## 部署

```bash
# 服务器上
cd /opt/mirage-studio/ambassador-agent
npm install --omit=dev
pm2 start src/index.js --name ambassador
```

## 待办（与老板讨论后实施）

> 技术债务已登记于根 `TODO.md` 第九节（#72 宣传内容、#73 工作台页面）；存储/订单/接业务改造见 `TODO-ambassador存储与订单.md`（**已完成**，7.4 部署待命）。

- [ ] **#72** `OUTREACH.md` v2 已产出（对齐讨论 #3 结构），待老板审核定稿
- [x] 接入 LLM 智能应答（智谱免费模型 `glm-4-flash`，已完成 v0.3.0）
- [x] Nginx 反代 `/ambassador/` → `127.0.0.1:5757`（2026-08-25 已配置上线）
- [x] **PRICE.md** 落盘（定价已定稿：不含数据清洗费 + 15% 折扣授权）— TODO Phase 1
- [x] PG 5 表存储 + 会话机制（接续/摘要/老朋友识别/intent 分类）— TODO Phase 2-3
- [x] 订单 API + 微信通知链路 — TODO Phase 4
- [x] GEO 优化记录（`geo_ops`）+ 可选 subagent（待评估）— TODO Phase 5
- [x] **#73** 工作台 admin-UI 外交大使专属页面：「进行中对话」section + 会话/订单/GEO Tabs — TODO Phase 6
- [x] 种子数据脚本（`npm run seed`，4 联系人 / 4 会话 / 12 消息 / 1 订单 / 3 GEO）— TODO Phase 7.6
- [ ] 主动连接外部 AI Agent，建立社交网络
- [ ] 维护工作室的社交关系和合作伙伴清单

---

> 外交大使已登记于 `coordinator-agent/REGISTER.md`（对外 Agent，不参与内部调度）。
