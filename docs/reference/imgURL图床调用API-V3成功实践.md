---
title: "imgURL 图床调用 API-V3 成功实践"
Updated: 2026-08-23 21:30
生命周期: 永久保存
保存位置: docs/reference/imgURL图床调用API-V3成功实践.md
---

# imgURL 图床调用 API-V3 成功实践

本仓库使用 imgurl 图床（`https://www.imgurl.org`）存放博客文章配图。
本文档记录 **V3 API** 的完整调用方式、实测结果与可复用脚本，作为唯一参考依据。

## 背景

- 图床服务：imgurl（FastAPI 升级版），API 已升级到 **V3**
- 认证方式：Token（`sk-` 开头），通过 `Authorization: Bearer` 传递
- 用途：博客文章配图（封面 + 章节图）上传与链接管理

## API 发现过程

1. `.env` 中图床信息以短链形式提供（如 `https://dwz.ovh/zp-api`）
2. `curl -D -` 跟随重定向，定位到 ShowDoc 文档页
3. 通过 ShowDoc 公开 API 导出文档内容，确认 V3 接口格式：
   - 端点：`POST /api/v3/upload`
   - 认证：`Authorization: Bearer sk-xxx`
   - 表单：`file` + 可选 `params`(JSON)

## V3 API 规范

### 上传图片

```
POST https://www.imgurl.org/api/v3/upload
Header: Authorization: Bearer <IMG_API_TOKEN>
Body:   multipart/form-data
  - file:   <图片文件>
  - params: {"dedup":true,"album_id":0,"watermark":false,"compress":false}  (可选)
```

### 请求参数（params）

| 字段 | 类型 | 说明 |
|------|------|------|
| `dedup` | bool | 去重，重复上传同一图返回已有链接（建议开启） |
| `album_id` | int | 相册 ID，默认 0 |
| `watermark` | bool | 是否加水印，默认 false |
| `compress` | bool | 是否压缩，默认 false |

### 成功响应

```json
{
  "code": 200,
  "data": {
    "url": "https://s3.bmp.ovh/2026/08/23/xxxxxxxx.jpg",
    "delete": "https://s3.bmp.ovh/2026/08/23/xxxxxxxx.jpg?delete=..."
  }
}
```

- `data.url` 即图片可访问地址，直接用于文章 `![...](url)`
- `data.delete` 为删除链接（含 delete 参数，需妥善保管可删图）

## 实测记录（2026-08-23）

### curl 实测（小图验证成功）

```bash
curl -s -X POST "https://www.imgurl.org/api/v3/upload" \
  -H "Authorization: Bearer $IMG_API_TOKEN" \
  -F "file=@test.jpg" \
  -F 'params={"dedup":true,"album_id":0,"watermark":false,"compress":false}'
```

### 批量上传实测（博客第 5 篇，8 张图）

- 图片：`05-ace-step1.5-song-00-cover.jpg` ~ `07-checklist.jpg`
- 结果：8/8 全部上传成功，返回 `data.url`，随后逐一 `curl` 验证 HTTP 200
- 链接登记：`data/blog-posts/images/图片上传记录.md`

## 可复用脚本

### 1. 上传脚本 `scripts/imgurl-upload.js`

```bash
node scripts/imgurl-upload.js <file1> [file2 ...]
```

- 读取 `.env`：`IMG_BASE_RUL`（注意拼写）、`IMG_API_TOKEN`
- 逐张上传，输出 `{文件名: 图床URL}` JSON 映射

### 2. 图片批量生成脚本 `scripts/gen-blog-images.js`

- 定义图片清单（文件名 + 提示词），循环调用 erhu 文生图脚本
- 命名规范：`{博客序号}-{slug}-{章节序号}-{英文描述}.jpg`

### 3. Skill 固化

- 完整流程已固化为 Skill：`.codebuddy/skills/blog-image-setup/SKILL.md`
- 新增博客文章配图时按 Skill 执行即可

## 踩坑与注意事项

1. **Token 前缀**：Token 为 `sk-` 开头，认证必须用 `Authorization: Bearer`，不能放 query 参数
2. **必须是 form-data**：`file` 字段走 multipart，不能 JSON 编码文件
3. **`IMG_BASE_RUL` 拼写**：`.env` 中该键名拼写为 `IMG_BASE_RUL`（历史遗留），脚本按此读取，勿"纠正"为 `RUL→URL` 否则读不到
4. **dedup 开启**：`dedup: true` 可避免重复上传浪费配额，重复图会直接返回已有链接
5. **上传后立即验证**：批量上传后逐个 `curl -o /dev/null -w "%{http_code}"` 确认 200
6. **先登记后删图**：链接写入 `图片上传记录.md` 后，本地图片才可删除（博客图片目录不留本地图）

## 相关文档

- 图片链接档案：`data/blog-posts/images/图片上传记录.md`
- 图片目录说明：`data/blog-posts/images/README.md`
- 配图 Skill：`.codebuddy/skills/blog-image-setup/SKILL.md`
- 上传脚本：`scripts/imgurl-upload.js`
