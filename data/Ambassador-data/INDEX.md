---
Updated: 2026-08-25 18:30
生命周期: 永久保存
保存位置: data/Ambassador-data/INDEX.md
---

# Ambassador-data — 外交大使构建产物

> Ambassador Agent（外交大使）的数据目录，A2A 交互、对外宣传活动与接业务的记录。
> 存储采用 **PG 优先、JSON 回退**：配置 `DATABASE_URL`（部署）→ PostgreSQL 5 表；否则（本地开发）→ 本目录 JSON 文件，结构与 PG 表一一对应。

## 目录结构

```
data/Ambassador-data/
├── INDEX.md              # 本文件
├── contacts.json         # 交流对象档案（老朋友/新朋友 + 记忆摘要）
├── conversations.json    # 会话头（channel/intent/status + 摘要 + 订单关联）
├── messages.json         # 原始消息流水（90 天清理）
├── geo_ops.json          # GEO 优化记录
├── orders.json           # 业务订单（永久保留）
├── interactions.json     # A2A 交互日志（兼容保留）
└── outreach-records.json # 宣传记录（兼容保留）
```

## 数据说明

| 文件 | 对应 PG 表 | 内容 | 结构 |
|------|-----------|------|------|
| `contacts.json` | `contacts` | 交流对象档案：identity 识别 + 累计记忆 | `[{id, identity, name, entity_type, relationship, handles, summary, notes, tags, created_at, updated_at}]` |
| `conversations.json` | `conversations` | 会话头：分类 / intent / 状态 / 摘要 / 订单关联 | `[{id, contact_id, channel, intent, status, is_friend, summary, first_ts, last_ts, closed_ts, external_id}]` |
| `messages.json` | `messages` | 原始消息流水（含 LLM 失败标记） | `[{id, conversation_id, direction, content, ts, source, llm_success}]` |
| `geo_ops.json` | `geo_ops` | GEO 优化记录 | `[{id, action, target, topic, content, result, status, created_at}]` |
| `orders.json` | `orders` | 业务订单（关联会话/联系人，永久保留） | `[{id, conversation_id, contact_id, customer_name, contact, project_type, description, budget, expected_at, price_quote, status, created_at}]` |
| `interactions.json` | — | A2A 交互日志（兼容保留） | `[{ts, sender, message, reply, source}]` |
| `outreach-records.json` | — | 对外宣传记录（兼容保留） | `[{ts, platform, type, content, result}]` |

## 种子数据

```bash
cd ambassador-agent && npm run seed   # 重置 5 表后写入演示数据（幂等）
cd ambassador-agent && npm run seed -- --keep  # 不清空，追加
```

- 演示内容：4 联系人（老朋友/新朋友/客户/合作伙伴）、4 会话（1 open 供「进行中对话」展示）、12 消息、1 订单、3 GEO 记录
- 双模式兼容：有 `DATABASE_URL` 写 PG，否则写本目录 JSON

## 变更记录

- **2026-08-25**：目录创建（随 Ambassador LLM 接入 + 数据存储开发）
- **2026-08-25**：重构为 PG 5 表结构（contacts/conversations/messages/geo_ops/orders），本地 JSON 与 PG 表一一对应；新增种子脚本 `npm run seed`；`interactions.json` / `outreach-records.json` 降级为兼容保留
