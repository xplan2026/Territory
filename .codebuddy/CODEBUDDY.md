# 坐地虎 (Territory) - 主要记忆与功能文件

## 代号

**大副** — 本 AI 助手的代号。

## 仓库定位

本仓库（`/workspace`）的核心定位是：**坐地虎（Territory）** — 个人博客的升级版：以单一主题深化多类型创作的 **AI 辅助开源平台**。通过多个 AI Agent 协作，构成"**AI 辅助创作 + 发布 + 宣传**"的平台框架。

> **Mirage-Studio（幻觉工作室）** 是本项目的开发团队与实体 Demo，对外承接**生产 Agents 的按需改造**。

### 项目框架

| 角色 | Agent | 职责 |
|------|-------|------|
| 主 Agent | **Coordinator** | 统一调度层：意图解析、任务编排、状态管理 |
| 宣传大使 | **Ambassador** | 对外宣传 / 社交联络 / **接业务** |
| 生产 Agent | **Xujie / Lemong / Erhu / Zhupu** | 小说 / 歌曲 / MV / 族谱等各类型内容生产 |

> **生产 Agent 可以根据主题而变更、重新设计** — 主题不限于《幻觉》：可以是某行业的持续博文、其它小说、作者的短文与经历等等。坐地虎提供的是"AI 辅助创作 + 发布 + 宣传"的**平台框架**，而非绑定单一内容。

### 核心 Agent 一览

| Agent | 定位 | 触发方式 | 目录 |
|-------|------|----------|------|
| Coordinator-Agent | 统一调度层 | 接收用户指令 | `coordinator-agent/` |
| Xujie Writer Agent | 小说创作（生产 Agent） | 用户指令触发 | `xujie-writer-agent/` |
| Zhupu Manager Agent | 族谱管理（生产 Agent） | 随小说更新 / 用户指令 | `zhupu-manager-agent/` |
| Lemong Agent | AI 音乐创作（生产 Agent） | 用户指令触发 | `lemong-agent/` |
| Erhu Agent (二虎) | 数字人歌手 MV 制作（生产 Agent） | 用户指令触发 | `erhu-agent/` |
| Ambassador Agent (外交大使) | 对外宣传大使 / 接业务 | 外部 A2A 访问触发 | `ambassador-agent/` |

> **Coordinator-Agent**（统一调度层）— 已部署上线，负责所有 Agent 的任务编排与状态管理，详见 `coordinator-agent/AGENTS.md`。
>
> **二虎 (Erhu)** — 不仅是 MV 制作 Agent，更是 Mirage-Studio 的数字人歌手 IP 形象。MV 作品发布到官网和短视频平台。
>
> **重要约束**: Xujie / Lemong / Erhu 均为**用户指令触发**，非自动联动。小说更新不自动触发歌曲/MV 创作。

## 仓库配置

### 统一管理 (Single Source of Truth)

- **GitHub 主仓库（公开）**: `https://github.com/xplan2026/territory`
  - 对外展示的开源仓库，**不能提交 `.codebuddy/` 目录**（开发时使用）
  - 所有开发者仓库最终需提交到此 GitHub 仓库
  - 每个开发者长时间后重新进行开发，需对比此 GitHub 仓库，并首先执行 `git pull`

### 开发者仓库

> 均使用 cnb.cool 的 WebIDE 进行开发

| 开发者 | 仓库地址 |
|--------|---------|
| erhu-agent | `https://cnb.cool/erhu-agent/Territory`（本仓库，开发用，全量提交） |

### 双推策略

- **cnb 仓库（开发用）**: 需**全量提交**，但排除含敏感信息的文件（重点是 `.env*` 文件）
- **GitHub 仓库（公开）**: **不能提交 `.codebuddy/` 目录**（开发时使用），也不提交敏感文件
- 详见 `git-dual-push` Skill

### cnb.cool 平台（云原生开发）

- 我们使用 **cnb.cool 平台的 WebIDE** 进行云原生开发
- **`.cnb.yml`** 文件定义 WebIDE 启动项（启动命令、环境、依赖等）
- **`CNB_OPENAPI=https://api.cnb.cool/`** — cnb.cool 开放 API 端点（构建、制品库、Issue/PR 等）
- CodeBuddy 通过**插件**接入使用

## 构建数据保存

各 Agent 的构建产物保存在 `data/` 目录中，以 Agent 名称命名子目录（`data/LLMs.txt` 为全局索引，向 LLM 提供数据目录上下文）：

```
data/
├── LLMs.txt                    # 全局索引 — 向 LLM 提供数据目录上下文
│
├── Lemong-data/                # Lemong Agent 歌曲构建产物（单一信任源）
│   └── {歌名}/                 # 每首歌一个独立子目录
│       ├── {歌名}.mp3          # 生成的歌曲音频
│       ├── 歌词.md             # 歌词（含结构标注）
│       ├── 创作背景.md          # 原始创作描述（歌曲立意、歌词设计、音乐方向）
│       └── prompt.json         # 音乐生成的 prompt 参数
│
└── Erhu-data/                  # Erhu Agent MV 构建产物
    ├── INDEX.md                # 作品索引
    ├── plans/                  # 作品计划文档
    │   └── {日期}-{歌名}.md
    └── {歌名}/                 # 每个作品独立子目录（仅保留媒体文件）
        ├── {歌名}.mp3          # 从 Lemong-data 提取/复制的歌曲音频
        ├── {歌名}.mp4          # 完整 MV 视频
        └── images/             # MV 图片素材
│
├── Zhupu-data/                # Zhupu Manager Agent 族谱构建产物
│   ├── INDEX.md               # 家族索引
│   ├── graph/                 # ★ 关系子图（Agent 长期记忆，优化 LLM 缓存）
│   │   ├── 跨家族联姻图.json   #   根状关系图（主根·米家 + 4侧根 + 根须层）
│   │   └── 跨家族联姻图.md     #   ASCII根状总览 + Mermaid + 根须化规律
│   └── {家族名}/               # 每个家族独立子目录
│       ├── 族谱.json           # 族谱完整数据
│       ├── 家训.md             # 家训/家族文化
│       └── export/            # 导出文件目录
│
└── XujieWriter-data/           # Xujie Writer Agent 写作构建产物
    └── {书名}/                 # 每本书一个独立子目录
        ├── 大纲.md             # 卷章大纲、细纲
        ├── 世界观设定.md        # 世界观、规则体系
        ├── .novel/             # 创作工作区（镜头切换模式）
        │   ├── characters/
        │   │   ├── 姻亲/       #   ★ 各家族谱内人物档案
        │   │   └── 社会关系/   #   ★ 家族谱外重要角色档案（按模板）
        │   ├── chapters/参考/   #   v1 旧稿（已转参考，非正文）
        │   └── ...
        └── 章节/               # 各章节正文
```

> **创作模式**：《幻觉》采用**镜头切换模式**（`xujie-writer-agent/ai-fiction-writer/纯净版skill/镜头切换创作模式.md`）——同一时间线上分别+同步描述各家族动态（米/李/杨/何/于），并结合家族谱外重要社会关系展开叙事。v1 旧稿（10章）已转参考（`chapters/参考/`），非正文。

> **职责划分**：
> - `Lemong-data/` 是歌曲的**完整构建记录**（歌词 + 创作背景 + prompt + mp3），是单一信任源
> - `Erhu-data/` 只保留**最终媒体产物**（mp3 + mp4 + images），不含文本元数据
> - 歌词/创作背景/prompt 等文本数据不重复存储，统一由 `Lemong-data/` 管理

---

## 配套设施

### website（官方网站）

- **技术架构**: Astro 6 + Tailwind CSS + d3（数据可视化）+ marked（Markdown 渲染）；托管于 Cloudflare Pages
- **数据源**: `data/` 目录 — 全局索引（`LLMs.txt`）+ 各 Agent 构建产物（小说章节 / 歌曲 / MV / 族谱）
- **板块**: 小说 / 音乐 / MV / 族谱
- **域名**: `mirage.cc.cd`（橙云 proxied）
- **详细部署**: 见 `docs/部署记录/website部署方案.md`（权威方案）

### admin-ui（工作台）

- **技术架构**: React 18 + Vite 6 + Tailwind 4 + Zustand + TanStack Query + Radix UI
- **生产编排**: 工作台（创作指令入口）+ 各 Agent 工作台页面 + 产物管理 + 任务看板
- **通信通道与鉴权**:
  - Admin API（Coordinator :3100）
  - QR 扫码登录 → JWT 认证
  - 内部 A2A 仅 localhost（不对外暴露）

---

## Agent 详情

### Coordinator — 主 Agent（统一调度层）

- **创建日期**: 2026-08-09
- **定位**: 所有生产 Agent 的调度入口，负责意图解析、任务编排、状态管理
- **技术栈**: Node.js + Express（:3100）+ A2A 协议 + JWT 鉴权
- **特点**: 人控任务状态机（running → waiting → 人工确认回写），人类始终掌握决策
- **架构**: 通信层（iLink-bot 微信 / CLI / Admin-UI 工作台）→ Coordinator → Xujie / Lemong / Erhu / Zhupu
- **核心编排链**:
  - 小说链：用户指令 → Xujie Writer → Zhupu 同步族谱
  - 歌曲链：用户指令 → 小说上下文提取 → Lemong 创作
  - MV 链：用户指令 → Erhu 制作 MV
- **Agent 路径**: `coordinator-agent/`
- **定义文件**: `coordinator-agent/AGENTS.md`
- **开发计划**: `coordinator-agent/TODO.md`（33 项，6 个 Phase）
- **部署目标**: 4C4G 服务器 (`182.254.180.26`, `/opt/mirage-studio/coordinator-agent/`) ✅ 已部署
- **入口**: `src/index.js` — Express HTTP 服务，端口 3100
- **Admin UI**: `admin-ui/` — React SPA，**工作台**（创作指令入口 + 产物管理 + 看板 + AI 推广交互）
- **A2A 协议**: 内部 JSON-RPC + 对外 Google A2A 兼容接口
- **访问边界**:
  - Public: 对外 A2A 接口（速率限制）
  - Admin: Admin UI + Admin API（Basic Auth）
  - Internal: 内部 A2A API（仅 localhost）
- **详细设计**: 见 `coordinator-agent/AGENTS.md` + `TODO.md`

### Ambassador — 宣传大使（外交官）

- **定位**: 对外形象大使 / 外交官，自媒体与 AI 社区宣传与社交，**承接业务需求**
- **技术栈**: Node.js + Express（:5757）+ 对外 A2A 接口 + 智谱免费 LLM 智能应答
- **职责**: 对外宣传、社交关系维护、**接业务**
- **对外入口**: Google A2A 兼容接口
- **Agent 路径**: `ambassador-agent/`
- **定义文件**: `ambassador-agent/AGENTS.md`

### Xujie Writer — 小说创作 Agent

- **定位**: AI 辅助长篇小说创作（人控 AI 辅助）
- **功能**: 大纲 / 细纲 / 世界观设定 / 角色档案 / 章节创作全流程
- **特点**: 设定管理 + 逻辑一致性，由人掌控创意与决策
- **产出**: 《幻觉》四卷家族史诗（Demo 示例）
- **Agent 路径**: `xujie-writer-agent/`
- **定义文件**: `xujie-writer-agent/AGENTS.md`
- **构建数据**: `data/XujieWriter-data/`

### Lemong — AI 音乐创作 Agent

- **定位**: AI 歌曲创作，追求精细化控制
- **技术栈**: DeepSeek（歌词与结构）+ ACE Step1.5 API（音频生成）
- **产出**: 歌曲（歌词 + 音频）
- **Agent 路径**: `lemong-agent/`
- **定义文件**: `lemong-agent/AGENTS.md`
- **CLI 入口**: `lemong-agent/lemong-agent`
- **构建数据**: `data/Lemong-data/`

### Erhu（二虎）— 数字人歌手 MV 制作 Agent

- **定位**: AI 数字人歌手「二虎」的 MV 制作
- **技术栈**: 图片生成（文心一格）+ FFmpeg（视频合成）
- **产出**: MV 视频（发布官网 + 短视频平台）
- **IP 定位**: "二虎"是 Mirage-Studio 的数字人歌手形象
- **音色**: "二虎" — 沙哑随性、鼻音重，Eagles 风格男声
- **Agent 路径**: `erhu-agent/`
- **定义文件**: `erhu-agent/AGENTS.md`
- **CLI 入口**: `erhu-agent/erhu-agent`
- **构建数据**: `data/Erhu-data/`

### Zhupu — 族谱管理 Agent

- **定位**: 家族成员数字化管理、族谱树构建、关系查询与可视化
- **技术栈**: Node.js + JSON 存储
- **产出**: 族谱数据 / 关系图 / 家族文化档案
- **Agent 路径**: `zhupu-manager-agent/`
- **定义文件**: `zhupu-manager-agent/AGENTS.md`
- **CLI 入口**: `zhupu-manager-agent/zhupu-manager-agent`
- **构建数据**: `data/Zhupu-data/`
- **长期记忆**: `data/Zhupu-data/graph/跨家族联姻图.md` — 以米家主根为中心的根状关系图（主根4代 + 4侧根 + 根须层 + 横向闭合回路），确定性内容设计以最大化 LLM 缓存命中
- **CI/CD**: GitHub Actions + Cloudflare Pages 部署
- **用途定位**: 配合 Xujie Writer Agent 的小说《幻觉》角色管理 — 管理小说中虚构家族的族谱、辈分、人物关系，确保角色设定的一致性。族谱是《幻觉》的基础数据，《幻觉》是自媒体（歌曲/MV）的创作源。小说主线为米家百年沧桑。

---

## 文档目录

`docs/` 目录中的内容为**本项目所有子模块（Agent、Skill）共用**。

| 目录/文件 | 用途 |
|------|------|
| `docs/standard/` | **单一信任源 (Single Source of Truth)** — 所有标准配置、规范文档的汇总目录，是运维决策的权威参考 |
| `docs/standard/mirage-studio-positioning.md` | **工作室定位** — 顶层架构、模块关系、工作流、协作矩阵 SSOT |
| `docs/standard/admin-ui-workbench-design.md` | **Admin-UI 工作台设计** — v2.0 升级方案，4 个实施 Phase |
| `docs/standard/token-optimization-glossary.md` | **Token 优化术语表设计规范** — 适用于本项目内所有 Agent，每个 Agent 在其自身目录中单独实现 `GLOSSARY.md`（已配齐：coordinator / xujie-writer / zhupu-manager / lemong / erhu / ambassador） |
| `docs/standard/文档元数据规范.md` | **文档元数据必须项规则** — 所有 `.md` 文档顶部须含 `Updated`（精确到分钟）/ `生命周期`（永久保存｜开发阶段｜临时）/ `保存位置` 三项，用于版本判断与优先级判断 |
| `docs/部署记录/` | **部署记录与方案** — 权威部署方案（`website部署方案.md`、`admin-UI部署方案.md`）+ 历史部署记录，运维决策依据 |
| `docs/logs/` | **工作日志** — 每日工作日志（`YYYY-MM-DD.md`），记录任务进展与部署状态 |

> 所有关于服务器配置、模型供应商、部署规范等关键信息，均以 `docs/standard/` 下的文档为唯一可信来源。

> **个人开发习惯**：本项目由单一维护者开发。为**避免记忆冲突与决策漂移**，所有标准配置与规范只保留**一份权威文档**（存于 `docs/standard/`），各 Agent / 模块只引用、不复制。新增关键决策时，先在 `docs/standard/` 落档再实施。

### 环境变量文件（`.env` vs `.env.codebuddy`）

| 文件 | 存放内容 | 用途 | 是否入库 |
|------|----------|------|----------|
| `/workspace/.env` | 模型 API Key（DeepSeek / 智谱 / ACE / 百度）、Cloudflare 凭证、imgURL 图床、dnshe 域名、Coordinator 管理密钥等 | **应用运行配置**（各 Agent / 服务运行读取） | ❌ 否（`.gitignore` 排除） |
| `/workspace/.codebuddy/.env.codebuddy` | 服务器 SSH 私钥 + 连接参数（`SERVER_*` / `XPLAN_*`）、GitHub 双推 Token（`GITHUB_API_TOKEN`） | **开发运维配置**（IDE 与运维 Skill 专用：SSH 连接、双推） | ❌ 否（`.gitignore` 排除） |

> 区分原则：**应用凭据 → `.env`；开发运维凭据（SSH / 双推 Token）→ `.codebuddy/.env.codebuddy`**。两者均不得提交版本库。

> ⚠️ **高敏感警示**：`.env` 与 `.codebuddy/.env.codebuddy` 为**高敏感文件**（含 API Key、SSH 私钥、Git Token），**绝对不能提交到版本库**（GitHub / cnb 均不行）。这两个文件在**每次打开 WebIDE 时需由用户（米丰）手动添加**，不会自动生成、也不得复制到其他环境。若发现缺失，请向用户索要，切勿自行猜测或生成占位内容。

## 技能 (Skills)

### 服务器运维 Skill

> 服务器环境变量统一管理于 `.codebuddy/.env.codebuddy`（两份 SSH 私钥 + 连接参数 + GitHub Token），API 密钥等存于 `.env`。

#### xplan-smart-ops — 2C2G 服务器运维

- **Skill 路径**: `.codebuddy/skills/xplan-smart-ops/`
- **目标服务器**: 阿里云 2C2G (`39.106.176.161`)，root 用户，RSA 密钥
- **当前服务**: xplan-smart (PM2)
- **功能**: SSH 连接管理、服务器健康检查、PM2 进程管理、Nginx 管理、日志查看
- **辅助脚本**:
  - `scripts/xplan-smart-ssh.sh` — SSH 连接封装
  - `scripts/xplan-smart-healthcheck.sh` — 综合健康检查
- **环境变量前缀**: `XPLAN_*`（定义在 `.codebuddy/.env.codebuddy`）

#### MirageStudio-ops — 4C4G 服务器运维

- **Skill 路径**: `.codebuddy/skills/MirageStudio-ops/`
- **目标服务器**: 腾讯云 PK109 4C4G (`182.254.180.26`)，ubuntu 用户，ed25519 密钥，sudo
- **当前服务**: `jjzz-music`、`coordinator-agent`（PM2，端口 3100）、`ambassador-agent`（PM2，端口 5757）
- **部署状态**: Coordinator-Agent + Ambassador-Agent 已部署（`/opt/mirage-studio`）；website 部署由 Cloudflare Pages 承担，服务器已退出 website 部署链路（见 `docs/部署记录/website部署方案.md`）
- **功能**: SSH 连接管理、服务器初始化、项目部署、服务状态检查、日志查看
- **辅助脚本**:
  - `scripts/server-manager.sh` — 主管理入口
  - `scripts/utils.sh` — SSH/SCP 工具函数
  - `scripts/server-scripts/` — 部署、配置、状态、日志等子脚本
- **环境变量前缀**: `SERVER_*`（定义在 `.codebuddy/.env.codebuddy`）

#### git-dual-push — Git 双推

- **Skill 路径**: `.codebuddy/skills/git-dual-push/`
- **功能**: 将提交同时推送到 cnb.cool 和 GitHub 两个远程仓库
- **认证**: GitHub 使用 Token 认证（`GITHUB_API_TOKEN`，定义在 `.codebuddy/.env.codebuddy`）
- **远程**: `cnb` (cnb.cool) + `github` (GitHub)
- **触发词**: "双推"、"commit and push"、"提交并推送"

### Cloudflare 技能族 — 平台开发与运维

安装在 `.codebuddy/skills/`，通过 `npx skills add cloudflare/skills` 获取，重启后从 Git 恢复。

| 技能 | 路径 | 用途 |
|------|------|------|
| cloudflare | `.codebuddy/skills/cloudflare/` | Cloudflare 核心平台（Workers, Pages, KV, D1, R2, AI, WAF 等） |
| agents-sdk | `.codebuddy/skills/agents-sdk/` | Cloudflare Agents SDK（有状态 Agent、Workflows、WebSocket） |
| cloudflare-email-service | `.codebuddy/skills/cloudflare-email-service/` | 事务邮件收发（Email Sending + Routing） |
| cloudflare-one | `.codebuddy/skills/cloudflare-one/` | Zero Trust / SASE（Access, Gateway, WARP, Tunnel） |
| cloudflare-one-migrations | `.codebuddy/skills/cloudflare-one-migrations/` | 从 Zscaler/Palo Alto/VPN 迁移到 Cloudflare One |
| durable-objects | `.codebuddy/skills/durable-objects/` | Durable Objects 开发与审查 |
| sandbox-sdk | `.codebuddy/skills/sandbox-sdk/` | 沙箱化代码执行（AI 代码解释器、CI/CD） |
| turnstile-spin | `.codebuddy/skills/turnstile-spin/` | Turnstile 验证码端到端集成 |
| web-perf | `.codebuddy/skills/web-perf/` | Web 性能分析（Core Web Vitals） |
| workers-best-practices | `.codebuddy/skills/workers-best-practices/` | Workers 生产最佳实践 |
| wrangler | `.codebuddy/skills/wrangler/` | Wrangler CLI 命令与配置 |

### CNB 平台技能族 — 代码仓库与 CI/CD

| 技能 | 路径 | 用途 |
|------|------|------|
| cnb-api | `.codebuddy/skills/cnb-api/` | CNB 平台 API 交互 |
| cnb-code-commit | `.codebuddy/skills/cnb-code-commit/` | 编写代码、提交并创建 PR |
| cnb-code-review | `.codebuddy/skills/cnb-code-review/` | PR 代码评审 |
| cnb-docs | `.codebuddy/skills/cnb-docs/` | CNB 平台文档查询 |
| cnb-pipeline | `.codebuddy/skills/cnb-pipeline/` | .cnb.yml 流水线配置 |
| cnb-plugin-market | `.codebuddy/skills/cnb-plugin-market/` | CNB 插件市场 |
| cnb-pr-diff | `.codebuddy/skills/cnb-pr-diff/` | PR diff 获取 |
| cnb-pr-summary | `.codebuddy/skills/cnb-pr-summary/` | PR 变更总结 |
| cnb-repo-knowledge-base | `.codebuddy/skills/cnb-repo-knowledge-base/` | 仓库知识库检索 |
| cnb-tapd-resource-fetcher | `.codebuddy/skills/cnb-tapd-resource-fetcher/` | TAPD 资源获取 |
| cnb-text-path-converter | `.codebuddy/skills/cnb-text-path-converter/` | 相对路径转换 |
| cnb-upload-attachment | `.codebuddy/skills/cnb-upload-attachment/` | 上传附件到 Issue/PR |
| cnb-npc-delegate | `.codebuddy/skills/cnb-npc-delegate/` | NPC 协同委托 |
| cnb-npc-search | `.codebuddy/skills/cnb-npc-search/` | NPC 角色搜索 |

## MCP 服务器

配置在 `.codebuddy/mcp.json`，重启后从 Git 恢复。通过 `npx mcp-remote` 代理连接 Cloudflare 远程托管 MCP 端点。

| 服务器 | 端点 | 认证 |
|--------|------|------|
| `cloudflare-docs` | `https://docs.mcp.cloudflare.com/mcp` | 公开（无需认证） |
| `cloudflare-bindings` | `https://bindings.mcp.cloudflare.com/mcp` | CLOUDFLARE_API_TOKEN |
| `cloudflare-builds` | `https://builds.mcp.cloudflare.com/mcp` | CLOUDFLARE_API_TOKEN |
| `cloudflare-observability` | `https://observability.mcp.cloudflare.com/mcp` | CLOUDFLARE_API_TOKEN |
| `cloudflare-api` | `https://api.mcp.cloudflare.com/mcp` | CLOUDFLARE_API_TOKEN |

> Cloudflare 凭证（`CLOUDFLARE_API_TOKEN` / `CLOUDFLARE_ACCOUNT_ID`）定义在 `.env` 文件中，MCP 配置使用环境变量占位符引用。

---

## 接业务

Mirage-Studio 开发团队可承接**生产 Agents 的按需改造**：

- 根据你的主题定制内容生产 Agent（行业博文 / 小说 / 经历分享等）
- 部署坐地虎平台框架（Coordinator + Admin-UI + website）
- 对接你的发布渠道（官网 / 公众号 / 短视频 / 音频平台）

## Demo：示例主题《幻觉》

《幻觉》是坐地虎平台的示例主题，由 Mirage-Studio 实际生产运营：

| 类型 | 作品 | 说明 |
|------|------|------|
| 小说 | 《幻觉》 | 四卷家族史诗（1914–2023，米家四代人） |
| 歌曲 | 《归航109》 | Pop-rock ballad（Eagles 风格） |
| 歌曲 | 《幻觉》 | 草原诗 ambient folk |
| MV | 《此身长在画图间》 | 古风民谣 |
| MV | 《渔利》 | 古风民谣（网约车隐喻） |
| 族谱 | 五大家族族谱 | 小说角色族谱数据（米/何/于/李/杨） |

## 官方网站

| 项目 | 详情 |
|------|------|
| 目录 | `website/` |
| 技术栈 | Astro 5 SSG |
| 托管 | Cloudflare Pages（项目 `mirage-studio-website`） |
| 域名 | `mirage.cc.cd`（橙云 proxied） |
| 板块 | 小说 / 音乐 / MV / 族谱 |

> 媒体由 Pages 原生静态资产托管（原生 Range 206），文本走 D1；详细部署见 `docs/部署记录/website部署方案.md`（权威方案）。

---

> **注意**: 此文件是大副的主要记忆和功能定义文件，所有对话上下文以此为准。
> `.env` 文件包含敏感配置信息（Token、密钥等），**不得提交到版本控制系统**。
> `.codebuddy/.env.codebuddy` 包含服务器 SSH 私钥、连接参数和 GitHub 认证 Token，**同样不得提交**。
> **双推策略**: GitHub 仓库公开，**不能提交 `.codebuddy/` 目录**；cnb 为开发仓库需全量提交但排除 `.env*` 等敏感文件。
