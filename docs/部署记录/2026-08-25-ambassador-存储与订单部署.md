---
Updated: 2026-08-25 07:33
生命周期: 永久保存
保存位置: docs/部署记录/2026-08-25-ambassador-存储与订单部署.md
---

# 2026-08-25 · Ambassador 存储与订单部署（PG + PRICE + 订单微信通知）

## 背景

Ambassador 存储与接业务改造（`TODO-ambassador存储与订单.md`，7 个 Phase）实施完成并通过本地 E2E 后，本日完成 4C4G 服务器（`182.254.180.26`）部署上线。

核心变更：对外交流记录从 JSON 迁移到 **PostgreSQL 5 表**（contacts / conversations / messages / geo_ops / orders）；新增 PRICE.md 定价；订单微信通知（Coordinator `/internal/notify.wechat`）；会话摘要 + 老朋友/新朋友机制。

> 设计依据：`docs/standard/ambassador-agent设计方案(定稿).md`（v2.1 实施完成）

## 部署清单

| # | 步骤 | 动作 | 结果 |
|---|------|------|------|
| 1 | PG 用户/库创建 | `CREATE USER ambassador` + `CREATE DATABASE ambassador OWNER ambassador`（密码与 `.env` DATABASE_URL 一致，纯字母数字免转义问题） | ✅ CREATE ROLE + CREATE DATABASE |
| 2 | 依赖安装 | `cd /opt/mirage-studio/ambassador-agent && npm install` | ✅ `pg` 安装成功（此前缺失），`require('pg')` 验证通过 |
| 3 | 服务重启 | `pm2 restart ambassador`（新代码 0.1.0 → 0.3.0，监听 3200 → 5757） | ✅ 启动即自动建表 5 张 + 连接 PG |
| 4 | 种子数据 | `npm run seed`（PG 模式，先重置 5 表再写入） | ✅ contacts=4 / conversations=4（1 open）/ messages=12 / orders=1 / geo_ops=3 |
| 5 | nginx 代理补齐 | `a-o-c.cc.cd` 站点新增 `location /ambassador/` → `http://127.0.0.1:5757/`（此前 Agent Card 声明的对外 A2A 地址 404 不可达） | ✅ `nginx -t` 通过 + reload；外部 URL 可达 |
| 6 | 文档更新 | TODO 状态 ⏸ → ✅；新增本部署记录 | ✅ |

> 环境变量：Ambassador 从项目根目录 `/opt/mirage-studio/.env` 加载（唯一信任源，与 Coordinator 一致），无需独立 `.env`。

## 验证结果

| 验证项 | 结果 |
|--------|------|
| 端口监听 | `ss -tlnp` → `*:5757` ✅ |
| PG 建表 | `\dt` → contacts / conversations / geo_ops / messages / orders 共 5 表，owner=ambassador ✅ |
| 服务日志 | `[store] PostgreSQL connected`；`存储模式: PostgreSQL`；LLM 启用（glm-4-flashx 智谱免费）；订单通知指向 `127.0.0.1:3100/internal/notify.wechat` ✅ |
| `/health` | `{"status":"ok","storeMode":"pg",...}` ✅ |
| `/admin/status` | contacts=4, conversations=4, openConversations=1, orders=1, geoOps=3, llmFailures=1, interactions=12 ✅ |
| `/admin/conversations?status=open` | 陈晓 open 会话 ✅ |
| `/admin/orders` | 张总全案合作订单（¥6,999 起）✅ |
| `/admin/contacts` | 4 联系人 ✅ |
| 对外 A2A（经 nginx） | `https://a-o-c.cc.cd:5656/ambassador/.well-known/agent.json` → Agent Card ✅；`/ambassador/a2a`（agent/list）→ A2A 发现响应 ✅ |
| Coordinator 代理 | `/admin/ambassador/*` → `127.0.0.1:5757`（默认值，无需配置）✅ |

## 遗留事项

- Admin-UI 通过 Coordinator `/admin/ambassador/*` 访问 Ambassador，未配置 `AMBASSADOR_ADMIN_TOKEN`（默认 localhost 免认证，对外不可达，风险可控）
- nginx `[warn] conflicting server name "a-o-c.cc.cd" on 0.0.0.0:80` — 历史既有警告，与本次变更无关
- 备份文件：`/etc/nginx/sites-available/mirage-studio.bak-20260825-ambassador`（回滚用）

## 关联文档

- `TODO-ambassador存储与订单.md` — 改造任务（7.4 部署已 ✅）
- `docs/standard/ambassador-agent设计方案(定稿).md` — 设计定稿 v2.1
- `2026-08-25-安全审计后重新部署.md` — 同日早些时候的安全审计部署（ambassador 未受影响，本次为独立部署）
