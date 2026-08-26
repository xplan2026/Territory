# GitHub 开源仓库首次推送记录

## 推送时间
2026-08-21

## 仓库信息

### CNB 私有仓库（完整内容）
- **仓库地址**: `https://cnb.cool/ward2026/Open-MirageStudio.git`
- **分支**: `open-miragestudio`
- **状态**: ✅ 已成功推送
- **内容**: 完整项目内容（包括 .codebuddy/ 和 .github/）

### GitHub 开源仓库（清洁版本）
- **仓库地址**: `https://github.com/xplan2026/Open-MirageStudio.git`
- **分支**: `main`（仅此分支）
- **状态**: ✅ 已成功推送
- **内容**: 排除敏感目录（.codebuddy/、.github/、.env）

## 敏感目录排除

**GitHub 开源仓库排除的目录：**
1. `.codebuddy/` - CodeBuddy 配置和技能文件
2. `.github/` - GitHub Actions 工作流文件
3. `.env` - 环境变量文件

## 推送策略

### CNB 仓库（全量推送）
```bash
git push cnb open-miragestudio
```

### GitHub 仓库（差异推送）
使用孤儿分支策略创建干净的提交历史：

```bash
# 1. 创建孤儿分支
git checkout --orphan clean-github-main
git rm -rf .
git checkout open-miragestudio -- .gitignore

# 2. 获取所有文件但排除敏感目录
git checkout open-miragestudio -- .
git rm -r --cached .codebuddy/ .github/ .env

# 3. 提交并推送
git add .gitignore
git commit -m "Initial commit for GitHub open source release"
git push github clean-github-main:main --force
```

## 双推 Differential Skill

已创建 `.codebuddy/skills/dual-push-differential/` skill，支持：
- 自动推送到 CNB 仓库（全量）
- 自动推送到 GitHub 仓库（排除敏感目录）
- 使用临时分支策略保持主分支清洁

**触发词**: "双推"、"commit and push"、"提交并推送"

**使用示例**:
```bash
# 自动脚本
/workspace/.codebuddy/skills/dual-push-differential/dual-push.sh

# 手动推送
git push cnb open-miragestudio  # CNB 全量
git checkout -b github-temp open-miragestudio
git rm -r --cached .codebuddy/ .github/
git add .gitignore
git commit -m "chore: Exclude sensitive directories for GitHub"
git push github github-temp:main --force
git checkout open-miragestudio
git branch -D github-temp
```

## Git Remote 配置

```bash
cnb      https://cnb:***@cnb.cool/ward2026/Open-MirageStudio.git (CNB 私有仓库)
github   https://xplan2026:***@github.com/xplan2026/Open-MirageStudio.git (GitHub 开源仓库)
origin   https://cnb:***@cnb.cool/ward2026/mirage-studio.git (原始仓库)
```

## 后续操作流程

1. **开发阶段**: 在 `open-miragestudio` 分支进行开发
2. **CNB 推送**: `git push cnb open-miragestudio`（包含所有文件）
3. **GitHub 推送**: 使用双推 skill 或手动流程（排除敏感目录）
4. **验证**: 检查 CNB 和 GitHub 仓库的提交历史

## 注意事项

1. GitHub 仓库应该只有 `main` 分支
2. GitHub 推送时必须排除 `.codebuddy/` 和 `.github/` 目录
3. CNB 推送包含所有文件（包括敏感目录）
4. 使用孤儿分支策略确保 GitHub 仓库的提交历史干净
5. 确保 `.env.example` 已包含所有必要的环境变量模板

## 敏感信息修复记录

已修复以下敏感信息：
- `docs/部署记录/2026-08-09-cloudflare-pages-部署.md`: Cloudflare API Token 替换为 `YOUR_CLOUDFLARE_API_TOKEN`

## 技术细节

### 孤儿分支（Orphan Branch）
使用 `git checkout --orphan` 创建无历史的干净分支，确保 GitHub 仓库不包含任何历史提交中的敏感信息。

### 强制推送
使用 `--force` 参数强制覆盖 GitHub main 分支，因为孤儿分支与现有历史不兼容。

### 临时分支策略
使用临时分支进行 GitHub 推送，保持本地 `open-miragestudio` 分支的干净和一致性。

## 相关文件

- `.codebuddy/skills/dual-push-differential/SKILL.md` - 双推技能配置
- `.codebuddy/skills/dual-push-differential/dual-push.sh` - 双推自动化脚本
- `.env` - 环境变量配置
- `.gitignore` - Git 忽略规则

## 环境变量配置

在 `.env` 文件中配置：

```bash
# CNB 仓库
CNB_REPO_URL=https://cnb:TOKEN@cnb.cool/ward2026/Open-MirageStudio.git
CNB_BRANCH=open-miragestudio

# GitHub 仓库
GITHUB_REPO_URL=https://xplan2026:TOKEN@github.com/xplan2026/Open-MirageStudio.git
GITHUB_BRANCH=main
GITHUB_EXCLUDE_DIRS=.codebuddy,.github
```