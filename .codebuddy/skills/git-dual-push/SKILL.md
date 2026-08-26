---
name: git-dual-push
description: >
  将当前分支同时推送到 cnb.cool (cnb) 和 GitHub (github) 两个远程仓库。
  当用户说"提交并双推"、"双推"、"commit and push"、"提交+双推"、"推送到两个仓库"、"push to both remotes"时加载本 Skill。
  自动检查并修复两个 remote 的 Token 认证配置（CNB 用 cnb 用户 Token，GitHub 用 GITHUB_API_TOKEN）。
version: 1.2.0
---

# git-dual-push — 双推 Skill

将当前分支同时推送到 cnb.cool 和 GitHub 两个远程仓库。

## 触发条件

用户说"提交并双推"、"commit and push"、"双推"、"提交+双推"、"推送到两个仓库"时加载本 Skill。

## 执行流程

### 1. 确认远程仓库配置

检查两个 remote 是否已正确配置（以 `.env` 文件为准）：

```
cnb     → https://cnb.cool/erhu-agent/Territory.git
github  → https://github.com/xplan2026/Territory
```

**cnb（CNB）认证**：URL 必须携带 CNB 用户认证（`https://cnb:<TOKEN>@cnb.cool/erhu-agent/mirage-studio.git`）。
CNB Token 与用户名定义在 `/workspace/.env` 中：

| 键 | 定义文件 | 值 |
|----|---------|-----|
| 仓库 | `.env` (第24行) | `https://cnb.cool/erhu-agent/mirage-studio` |
| Git Username | `.env` (第26行) | `cnb` |
| Token | `.env` (第27行) | `Token: <值>` |

检查/修复 cnb：

```bash
# 检查当前配置
git remote get-url cnb

# 修复：cnb 不存在或 URL 无 Token 时，从 .env 读取 Token 后设置
cnb_token=$(sed -n 's/^Token://p' /workspace/.env | tr -d ' ')
git remote add cnb "https://cnb:${cnb_token}@cnb.cool/erhu-agent/mirage-studio.git" 2>/dev/null \
  || git remote set-url cnb "https://cnb:${cnb_token}@cnb.cool/erhu-agent/mirage-studio.git"
```

**github（GitHub）认证**：URL 必须携带 Token（`https://xplan2026:<TOKEN>@github.com/...`）。
Token 变量 `GITHUB_API_TOKEN` 定义在 `/workspace/.codebuddy/.env.codebuddy` 中。

如果 `github` 远程不存在，添加：

```bash
gh_token=$(sed -n 's/^GITHUB_API_TOKEN=//p' /workspace/.codebuddy/.env.codebuddy | tr -d ' ')
git remote add github "https://xplan2026:${gh_token}@github.com/xplan2026/mirage-studio.git"
```

如果 `github` 远程 URL 不含 Token，更新：

```bash
gh_token=$(sed -n 's/^GITHUB_API_TOKEN=//p' /workspace/.codebuddy/.env.codebuddy | tr -d ' ')
git remote set-url github "https://xplan2026:${gh_token}@github.com/xplan2026/mirage-studio.git"
```

> **Token 认证要求**: 两个远程 URL 都必须使用 Token 认证，否则 push 会失败。

### 2. 提交变更

**两个远程仓库的提交内容不同**，需分别处理：

#### 2.1 GitHub（公开仓库）— 排除 `.codebuddy/`

> ⚠️ **`.codebuddy/` 目录是开发时使用的**（含 Skill、MCP 配置、`.env.codebuddy` 等敏感/开发配置），**绝不能提交到公开的 GitHub 仓库**。

```bash
# 仅提交除 .codebuddy/ 以外的变更到 GitHub
git add -A -- . ':(exclude).codebuddy'
git commit -m "<描述性 commit message>"
```

#### 2.2 cnb（开发仓库）— 全量提交（排除敏感文件）

> cnb 仓库是**开发用仓库**，需要**全量提交**，但必须排除含敏感信息的文件，**重点是 `.env*` 文件**。

```bash
# 全量提交到 cnb，但排除 .env* 等敏感文件
git add -A -- . ':(exclude).env*'
git commit -m "<描述性 commit message>"
```

如果用户未指定 commit message，根据变更内容自动生成。

### 3. 双推

```bash
git push cnb main
git push github main
```

### 4. 验证

确认两个远程推送均成功，输出结果摘要。

## 环境变量

| 变量 | 定义文件 | 用途 |
|------|---------|------|
| `GITHUB_API_TOKEN` | `.codebuddy/.env.codebuddy` (第62行) | GitHub push 认证 |
| `Token`（CNB） | `.env` (第27行) | CNB push 认证（username=`cnb`） |
| CNB 仓库 URL | `.env` (第24行) | CNB 地址：`https://cnb.cool/erhu-agent/mirage-studio` |

## 注意事项

- **不要手动推送**: 始终通过本 Skill 或 `git push cnb main && git push github main` 命令双推，避免遗漏某一端
- **分支**: 当前始终推送到 `main` 分支。如需其他分支，用户需明确说明
- **Token 安全**: 两个 Token 仅在远程 URL 中使用，不在 commit message 或日志中暴露
- **`.codebuddy/` 不推 GitHub**: GitHub 仓库是公开的，`.codebuddy/` 目录（含 Skill、MCP 配置、`.env.codebuddy`）为开发时使用，**绝不提交到 GitHub**
- **cnb 全量提交**: cnb 是开发仓库，需全量提交，但必须排除敏感文件（重点是 `.env*` 文件）
