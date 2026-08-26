---
title: "博客图片目录说明"
Updated: 2026-08-23 21:30
生命周期: 永久保存
保存位置: data/blog-posts/images/README.md
---

# 博客图片目录

本目录管理 Mirage-Studio 博客（`data/blog-posts/`）文章的配图。

## 目录原则

- **本地不留图**：图片生成后上传 imgurl 图床，链接登记到 `图片上传记录.md`，随后**删除本地 jpg 文件**
- **链接单一信任源**：图片链接以 `图片上传记录.md` 为准，文章内直接引用 `https://s3.bmp.ovh/...` 图床地址
- 本目录常驻两个文档：`图片上传记录.md`（链接档案）+ `README.md`（本说明）

## 图片命名规范

```
{博客序号}-{slug}-{章节序号}-{英文描述}.jpg
```

示例：`05-ace-step1.5-song-00-cover.jpg`

| 段 | 说明 |
|----|------|
| 博客序号 | 博客文章序号（第 5 篇 = `05`） |
| slug | 文章英文标识（如 `ace-step1.5-song`） |
| 章节序号 | `00` = 封面，`01` 起 = 各章节配图 |
| 英文描述 | 图片内容简述（如 `cover`、`model`、`prompt`） |

## 完整工作流

1. **规划**：按文章章节列出图片清单（封面 1 张 + 每章节 1 张），写入批量生成脚本
2. **生成**：调用文生图模型（智谱 CogView-3-Flash，脚本 `erhu-agent/scripts/generate-image.js`）
3. **上传**：调用 `scripts/imgurl-upload.js` 批量上传图床（V3 API）
4. **登记**：把图床 URL 追加到 `图片上传记录.md` 表格
5. **回填**：文章 md 中用 `![描述](图床URL)` 引用
6. **清理**：确认登记后删除本地 jpg

> 以上流程已固化为 Skill：`.codebuddy/skills/blog-image-setup/SKILL.md`，新增博客文章配图时直接按 Skill 执行。
