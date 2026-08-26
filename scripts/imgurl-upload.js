#!/usr/bin/env node
/**
 * imgurl 图床上传脚本（V3 API）
 *
 * 用法:
 *   node scripts/imgurl-upload.js <file1> [file2 ...]
 *
 * 说明:
 *   - 读取 .env 中 IMG_BASE_RUL / IMG_API_TOKEN
 *   - V3 API: POST {base}/api/v3/upload
 *     Header: Authorization: Bearer sk-xxx
 *     Body:   multipart/form-data (file + params)
 *   - 输出 {文件名: 图床URL} JSON 映射
 */

const fs = require('fs');
const path = require('path');

// ---- 加载 .env ----
const envPath = path.resolve(__dirname, '..', '.env');
if (!fs.existsSync(envPath)) {
  console.error('错误: 找不到 .env 文件');
  process.exit(1);
}
const envContent = fs.readFileSync(envPath, 'utf-8');
envContent.split('\n').forEach(line => {
  const m = line.match(/^\s*(\w+)\s*=\s*(.+?)\s*$/);
  if (m) process.env[m[1]] = m[2].replace(/["']/g, '');
});

const BASE = (process.env.IMG_BASE_RUL || 'https://www.imgurl.org').replace(/\/+$/, '');
const TOKEN = process.env.IMG_API_TOKEN;

async function upload(filePath) {
  const fileName = path.basename(filePath);
  const form = new FormData();
  form.append('file', new Blob([fs.readFileSync(filePath)]), fileName);
  form.append('params', JSON.stringify({
    dedup: true,
    album_id: 0,
    watermark: false,
    compress: false
  }));

  const res = await fetch(`${BASE}/api/v3/upload`, {
    method: 'POST',
    headers: { 'Authorization': `Bearer ${TOKEN}` },
    body: form
  });
  const json = await res.json();
  if (json.code !== 200 || !json.data || !json.data.url) {
    throw new Error(`${fileName} 上传失败: ${JSON.stringify(json)}`);
  }
  return json.data.url;
}

async function main() {
  const files = process.argv.slice(2);
  if (files.length === 0) {
    console.error('用法: node scripts/imgurl-upload.js <file1> [file2 ...]');
    process.exit(1);
  }
  const result = {};
  for (const f of files) {
    if (!fs.existsSync(f)) {
      console.error(`文件不存在: ${f}`);
      process.exit(1);
    }
    const url = await upload(f);
    result[path.basename(f)] = url;
    console.log(`✅ ${path.basename(f)} -> ${url}`);
  }
  console.log('\n=== 图床 URL 映射 ===');
  console.log(JSON.stringify(result, null, 2));
}

main().catch(e => {
  console.error('错误:', e.message);
  process.exit(1);
});
