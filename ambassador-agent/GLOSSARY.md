---
Updated: 2026-08-25 17:10
生命周期: 永久保存
保存位置: ambassador-agent/GLOSSARY.md
---

# GLOSSARY — 自定义名词速查

> 本文件在 Ambassador Agent 会话启动时加载。集中定义自定义名词，避免在各文件中重复解释。
>
> **信任层级**: `docs/standard/custom_nouns.md`（项目级权威源，完整定义） > 本文件（会话速查表）
>
> **设计原则**: 见 `docs/standard/token-optimization-glossary.md`

---

## 身份与角色

| 名词 | 定义 |
|------|------|
| **Ambassador**（外交大使） | Mirage-Studio 对外形象大使/外交官，自媒体平台 + AI 社区宣传与社交 |
| **定位分工** | 大副（Coordinator）**对内调度**；外交大使**对外宣传与社交**，互补关系 |
| **大副** (First Mate) | Coordinator-Agent 代号，统一调度员（对内） |
| **老板** (Boss / Mifon / 米丰) | 项目所有者 / 上级，GitHub: xplan2026（废弃称谓：舰队长） |
| **Mirage-Studio** | 独立自媒体 IP 工作室，以小说《幻觉》为基石 |
| **坐地虎 / Territory** | 开源项目定位（2026-08-25 定稿）— 个人博客网站的升级版；Mirage-Studio 是其实体/Demo |

## 架构与协议

| 名词 | 定义 |
|------|------|
| **A2A** | Agent-to-Agent 协议 — Google A2A 兼容（JSON-RPC 2.0 over HTTP） |
| **端口 5757** | Ambassador 独立进程端口（`AMBASSADOR_PORT` 可覆盖；定稿讨论 #6） |
| **Agent Card** | `/.well-known/agent.json` — A2A 发现机制 |
| **OUTREACH.md** | ★ 对外交涉与宣传内容单一信任源（启动时加载，frontmatter 被忽略，v2 待审核 #72） |
| **PRICE.md** | ★ 接业务定价表（咨询免费 / 标准部署 ¥1,999 / 定制 Agent ¥999 起 / 全案 ¥6,999 起 / 维护 ¥299/月；**不含数据清洗费**；15% 折扣授权） |
| **GEO 优化** | 生成式引擎优化 — 持续向 AI 引擎投喂/测试/监控，记录于 `geo_ops` 表；可选 GEO subagent |
| **老朋友 / 新朋友** | 按 identity（agentId/邮箱/handle）识别交流对象；老朋友加载历史记忆进回复 |
| **会话摘要** | 对话结束后 LLM 提炼，写 `conversations.summary` 并累加 `contacts.summary` |
| **对外入口** | `https://a-o-c.cc.cd:5656/ambassador/a2a/`（Nginx 反代，规划中） |

## A2A 端点与方法

| 端点 / 方法 | 说明 |
|------|------|
| `GET /.well-known/agent.json` | A2A Agent Card（发现） |
| `POST /a2a` | JSON-RPC 批处理入口 |
| `GET /health` | 健康检查 |
| `agent/list` | 返回 Agent Card |
| `agent/skills` | 技能列表（intro / promotion） |
| `message/send` | 处理访客消息，基于 OUTREACH.md 回复 |

## 数据与目录

| 路径 | 说明 |
|------|------|
| `ambassador-agent/AGENTS.md` | Agent 定义 |
| `ambassador-agent/SOUL.md` | 灵魂定义（身份/使命/边界） |
| `ambassador-agent/OUTREACH.md` | 对外交涉与宣传内容单一信任源 |
| `ambassador-agent/PRICE.md` | 接业务定价表（单一信任源） |
| `ambassador-agent/src/index.js` | A2A 服务入口 |
| 部署位置 | 4C4G 服务器 (`182.254.180.26`) + PM2（`/opt/mirage-studio/ambassador-agent`） |

## 技术债务

| 编号 | 事项 |
|------|------|
| #72 | OUTREACH.md v2 已产出，待老板审核定稿 |
| #73 | 工作台 admin-UI 外交大使专属页面 — ✅ 已实现（2026-08-25：进行中对话 section + 会话/订单/GEO Tabs，见 `TODO-ambassador存储与订单.md` Phase 6） |
| — | 存储/订单/接业务改造（PG 5 表 + 会话机制 + GEO + 5757 端口 + 种子脚本）— ✅ 已完成（见 `TODO-ambassador存储与订单.md`） |

## 调度

| 名词 | 定义 |
|------|------|
| 注册状态 | 已登记于 `coordinator-agent/REGISTER.md`（**对外 Agent，不参与内部调度**，不在 agent-card.js） |
| 触发方式 | 外部 A2A 访问触发（外部 AI / AI 社区 / 外网访客）；订单/接业务随对话触发 |

---

> **维护规则**: 新增/修改自定义名词时，先更新 `docs/standard/custom_nouns.md`（权威源），再同步更新本表。
