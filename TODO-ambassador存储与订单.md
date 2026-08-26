# TODO — Ambassador 存储与接业务改造（PG + PRICE.md + 订单微信通知）

> 状态：**✅ 实施完成 + 已部署上线（4C4G 服务器，PostgreSQL 模式）** | 创建：2026-08-25 | 负责人：大副
> 来源：`docs/standard/ambassador-agent设计方案(定稿).md` 讨论 #4（✅ 已确认）+ 讨论 #5（✅ 已定稿）
> 背景：Ambassador 对外交流记录从 JSON 迁移到 PostgreSQL（5 表：contacts/conversations/messages/geo_ops/orders）；新增 `PRICE.md` 定价（已落盘）；订单微信通知；对话摘要 + 老朋友/新朋友机制；GEO 优化记录

## 1. 背景与目标

- 现状：`data/Ambassador-data/` 3 个 JSON 文件（interactions / outreach-records / contacts），并发写风险、无查询、无事务约束
- 决策：**PostgreSQL 为主库**（服务器 PG14 仅 localhost:5432，Ambassador 同机部署）
- 设计定稿：讨论 #5 — 4 表（`contacts` / `conversations` / `messages` / `geo_ops`）+ 摘要机制 + 会话接续 + GEO
- 本地开发适配：无 `DATABASE_URL` 时退回 JSON 文件（仅本地开发，非生产降级）
- 订单及时性：复用 Coordinator 微信通道（iLink-bot 由 Coordinator 独占登录）推送订单通知

## 2. 目标架构

```
外部联络 → Ambassador (:5757)
  ├─ 消息 → conversations + messages（会话接续：3 分钟无新消息关闭并提炼摘要）
  ├─ 摘要 → contacts.summary（长期记忆，老朋友/新朋友识别）
  ├─ 订单 → orders（永久保留）+ 微信通知
  ├─ GEO  → geo_ops（持续优化记录）
  └─ 无 DATABASE_URL → 退回 JSON（仅本地开发）
     ↓ 订单入库后
Coordinator (/internal/notify.wechat, 仅 localhost) → wechatChannel.sendText(WECHAT_ADMIN_ID)
```

## 3. 改造清单

### Phase 1 — PRICE.md 落盘
- [x] 1.1 创建 `ambassador-agent/PRICE.md`（定价表 + 价格说明，供 OUTREACH.md 引用）✅ 2026-08-25
  - 定价（已定稿）：咨询免费 / 标准部署 ¥1,999 / 定制 Agent ¥999 起 / 全案 ¥6,999 起 / 维护 ¥299 每月
  - 申明：**不含数据清洗费**（清洗 / 标注 / 迁移按量另报）
  - 申明：Ambassador 享 **15% 折扣授权**，仅竞价 / 竞争场景可动用，不轻易松口

### Phase 2 — 存储层（5 表 + JSON 回退）
- [x] 2.1 `src/store/pg.js` 内置建表 SQL：`contacts` / `conversations` / `messages` / `geo_ops` / `orders` + 8 个索引 ✅
- [x] 2.2 存储层封装 `pg`（Node-postgres pool max 10，仅 localhost 连接），读写接口兼容 ✅
- [x] 2.3 无 `DATABASE_URL` → 退回 JSON 文件存储（`src/store/json.js`，`data/Ambassador-data`）✅
- [x] 2.4 存量 JSON 迁移：无存量业务数据（interactions/outreach-records 为空），N/A ✅

### Phase 3 — 会话机制（摘要 + 接续 + 老朋友/新朋友）
- [x] 3.1 老朋友/新朋友识别：按 identity（agentId→email→uri→name）查 `contacts`，未命中创建档案 ✅
- [x] 3.2 LLM prompt 注入记忆：命中老朋友 → 加载 `contacts.summary` + 最近会话摘要 ✅
- [x] 3.3 会话接续：同一 contact 3 分钟内活跃 open 会话 → 续接同 `conversation_id`；否则新建并标记 `is_friend` ✅
- [x] 3.4 会话关闭 + 摘要提炼：`src/scheduler.js` 每 60s 扫描 `last_ts > 3 分钟且 status='open'` → LLM 提炼 ≤200 字摘要 → 写 `conversations.summary` + 累加 `contacts.summary`（失败重试一次后跳过标记）✅
- [x] 3.5 intent 分类：LLM 单次调用输出 `{intent, reply}`（`response_format=json_object`），解析失败用关键词规则兜底 ✅
- [x] 3.6 LLM 失效保障：`direction='in'` + `llm_success=false` → 原始消息完整入库，会话标记待处理（status/intent 老板可改）✅
- [x] 3.7 清理：`messages` 90 天（`AMBASSADOR_MSG_RETENTION_DAYS` 可配）；`conversations` 仅清「closed + 超期 + 无订单」；订单关联会话受保护 ✅

### Phase 4 — 订单 + 微信通知
- [x] 4.1 `src/orders.js`：`extractOrderFields` 规则提取（邮箱/电话/微信/预算/项目类型）+ `looksLikeOrder` 启发式 + 创建订单（订单号 + 关联会话/联系人）✅
- [x] 4.2 Coordinator `POST /internal/notify.wechat`（仅 localhost，body `{ content }`）→ `wechatChannel.sendText(WECHAT_ADMIN_ID, content)` ✅
- [x] 4.3 Ambassador 订单入库后 → 配置 `AMBASSADOR_COORDINATOR_URL`（默认 `http://127.0.0.1:3100`）→ 调该端点 ✅
- [x] 4.4 通知失败仅记日志（订单已入库不丢失）✅

### Phase 5 — GEO 优化记录
- [x] 5.1 `geo_ops` 读写接口（action/target/topic/content/result），Admin API `GET/POST /admin/geo-ops` ✅
- [x] 5.2 Admin-UI GEO 视图：优化记录列表 + 新增记录 ✅
- [ ] 5.3 （可选，待评估）GEO subagent：专职 GEO 优化的独立子代理，读 `geo_ops` 工作 — 暂缓，待讨论

### Phase 6 — Admin-UI 适配
- [x] 6.1 Ambassador 页面：会话记录 Tab（列表 + 消息详情 + 摘要 + 意图老板修正 `POST /admin/conversations/:id/intent`）✅
- [x] 6.2 ★「进行中对话」section：15s 轮询 `GET /admin/conversations?status=open`；空态「当前无进行中的对话」✅
- [x] 6.3 「待处理」筛选（intent=unknown 等）— 会话列表支持 status/intent 过滤 ✅
- [x] 6.4 联系人档案视图（老朋友/新朋友 + 记忆摘要 + 关系类型 + 历史会话数）✅
- [x] 6.5 订单列表 / 订单详情展示 ✅

### Phase 7 — 验证与部署
- [x] 7.1 端口 5757：`src/index.js` 默认 `AMBASSADOR_PORT=5757`；Coordinator `AMBASSADOR_INTERNAL_URL` 默认 `http://127.0.0.1:5757` ✅
- [x] 7.2 全量文档端口引用更新（AGENTS.md / SOUL.md / GLOSSARY.md / 技术栈汇总 / custom_nouns / 定稿文档 / OUTREACH.md / TODO.md / 审计报告）✅
- [x] 7.3 本地 E2E：新朋友建档 → 老朋友识别 → intent=order → 自动订单 → 微信通知（404 降级）→ 会话接续 → 摘要提炼（conversations.summary == contacts.summary）→ GEO 读写 → Admin-UI `vite build` 通过 ✅
- [x] 7.4 部署 4C4G 服务器（PG 用户/库创建 → `npm install` → PM2 重启 → `npm run seed` → nginx `/ambassador/` 代理补齐）✅ 2026-08-25
- [x] 7.5 文档更新：AGENTS.md（存储 / 定价 / GEO 章节）+ OUTREACH.md 引用 PRICE.md ✅
- [x] 7.6 种子脚本：`npm run seed`（`scripts/seed.js`，默认先重置 5 表再写入，`--keep` 追加）— 演示数据：4 联系人 / 4 会话（1 open）/ 12 消息 / 1 订单 / 3 GEO；双模式兼容 ✅
- [x] 7.7 **Admin-UI 前端 dist 部署（缺口）**：Ambassador 页面代码（`AgentAmbassador.jsx` + `/ambassador` 路由 + Sidebar「对外」入口）已合入且本地 `vite build` 通过（7.3），但 **7.4 部署时未将 dist scp 到服务器**，线上 admin-ui 仍是 2026-08-11 旧版 → 工作台无 Ambassador 入口（仅在「产物浏览器」可见目录代码）。已补齐：`npm ci && npm run build`（2002 modules）→ scp `dist/*` → `/opt/mirage-studio/coordinator-agent/admin-ui/dist/`（旧版备份为 `dist.bak-20260825`）✅ 2026-08-25 线上 `http://a-o-c.cc.cd/` 返回新构建（`index-CF8MKSNz.js`）

## 4. 验收标准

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

## 5. 风险与回滚

- **风险**：PG 连接串误配 → 仅 localhost 连接，生产启动时强校验 `DATABASE_URL`，失败明确报错
- **风险**：摘要提炼消耗 LLM 免费额度 → 摘要 prompt 精简（≤200 字），失败重试一次后跳过并标记
- **风险**：会话接续误判（同 identity 不同人）→ identity 为唯一键，必要时 Admin-UI 手动合并档案
- **风险**：微信通知抢占 bot 凭据 → 复用 Coordinator 通道，Ambassador 不直接连 bot
- **回滚**：JSON 存储代码保留，`DATABASE_URL` 未设即回退；schema 变更走增量迁移
- **凭证**：`DATABASE_URL` 加入 `.env`（gitignore 已覆盖），不入库
