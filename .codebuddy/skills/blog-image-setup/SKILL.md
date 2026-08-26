---
name: blog-image-setup
description: >
  为博客文章配置配图的全流程 Skill。当新增/更新 data/blog-posts/ 下的博客文章、
  需要为文章生成封面与章节配图、上传图床并回填链接时加载本 Skill。
  覆盖：文生图模型调用（智谱 CogView-3-Flash）、图片编号规范、
  imgurl 图床 V3 API 上传、链接登记与本地图片清理。
version: 1.0.0
Updated: 2026-08-23 21:30
生命周期: 永久保存
保存位置: .codebuddy/skills/blog-image-setup/SKILL.md
---

# blog-image-setup — 博客文章配图 Skill

为 `data/blog-posts/` 下的博客文章配置完整配图：封面 + 每章节 1 张图，
生成 → 上传图床 → 登记链接 → 回填文章 → 清理本地文件。

## 触发条件

- 新增博客文章，需要配置封面与章节配图
- 已有文章需要补图 / 换图
- 用户要求"给博客配图"、"生成文章图片"、"上传图床"等

## 硬性要求

1. **每篇文章必须有封面**（章节序号 `00`）+ **每个章节 1 张配图**（`01` 起）
2. 图片统一命名：`{博客序号}-{slug}-{章节序号}-{英文描述}.jpg`
3. 图片上传图床后**必须删除本地图片**，链接登记到 `data/blog-posts/images/图片上传记录.md`
4. 文章内用 `![描述](图床URL)` 引用图床链接，不引用本地路径

## 执行流程

### 1. 规划图片清单

阅读文章（章节数量 N），确定图片数量 = 1 封面 + N 章节。为每张图编写中文提示词：
- 封面：文章主题的视觉概括（科技感插画、信息图风格适合技术博客）
- 章节图：与章节内容对应的示意/信息图（架构图、流程图、对比图、清单卡等）
- 提示词风格建议：`扁平插画` + 主题对象 + `深色背景，科技感信息图`，尺寸 `1024x1024`

### 2. 生成图片（文生图模型）

调用 erhu 的文生图脚本（智谱 CogView-3-Flash 主力，百度文心一格备用）：

```bash
node erhu-agent/scripts/generate-image.js "提示词" 1024x1024 data/blog-posts/images/{文件名}.jpg zhipu
```

- 单张生成适合少量图；多张图（≥4）建议写批量脚本 `scripts/gen-blog-images.js`（参考模板）
- 输出目录固定 `data/blog-posts/images/`，文件名遵循命名规范
- 生成失败会打印错误，可换 `baidu` provider 重试

### 3. 上传图床（imgurl V3 API）

批量上传全部生成图片：

```bash
node scripts/imgurl-upload.js data/blog-posts/images/*.jpg
```

脚本读取 `.env` 的 `IMG_BASE_RUL` / `IMG_API_TOKEN`，调用 `POST {base}/api/v3/upload`，
输出 `{文件名: 图床URL}` 映射。逐张确认 `✅` 后继续。

### 4. 登记链接

把上传成功的 URL 以表格形式**追加**到 `data/blog-posts/images/图片上传记录.md`：

| 编号 | 文件名 | 所属文章 | 用途 | 图床 URL |

- 编号 = 文件名章节序号（`00`/`01`/...），同一文章内按编号排序
- 登记完成 = 该图具备唯一可信链接，之后才能删除本地文件

### 5. 回填文章

在文章 md 对应位置插入图片引用：

```markdown
![封面：xxx](https://s3.bmp.ovh/2026/MM/DD/xxxx.jpg)
```

每张图放在对应章节的开头，封面放文章最前。同步更新 `data/blog-posts/INDEX.md`（如为新增文章）。

### 6. 清理本地图片

确认图床链接已登记后删除本地 jpg：

```bash
rm data/blog-posts/images/*.jpg
```

目录内只保留 `图片上传记录.md` 与 `README.md`。

## 环境变量

| 变量 | 定义文件 | 用途 |
|------|---------|------|
| `ZHIPU_API_KEY` / `ZHIPU_BASE_URL` / `ZHIPU_TEXT2IMAGE_MODEL` | `.env` | 文生图（智谱 CogView-3-Flash） |
| `BAIDU_AK` / `BAIDU_SK` | `.env` | 文生图备用（百度文心一格） |
| `IMG_BASE_RUL` | `.env` | 图床地址（默认 `https://www.imgurl.org`） |
| `IMG_API_TOKEN` | `.env` | 图床 API Token（`sk-` 开头，Bearer 认证） |

## 相关文档

- 链接登记表：`data/blog-posts/images/图片上传记录.md`
- 目录说明：`data/blog-posts/images/README.md`
- 图床 API 实践：`docs/reference/imgURL图床调用API-V3成功实践.md`
- 批量生成脚本模板：`scripts/gen-blog-images.js`
- 上传脚本：`scripts/imgurl-upload.js`

## 注意事项

- **先登记后删除**：严禁在上传记录未登记前删除本地图片
- 图床 dedup 参数已开启（`dedup: true`），重复上传同一图会返回已有链接
- 文章 md 里不要留本地图片路径引用，否则删除后会出现死链
- 若图片数量很多（>10），优先写批量脚本，避免逐张手工调用
