/**
 * 项目知识索引 — 供 iLink-bot 内容查询 + 对话知识注入
 *
 * 扫描 data/ 目录（歌曲/小说/族谱/MV），生成轻量索引（TTL 缓存）。
 * data 目录路径: 环境变量 DATA_DIR 优先，否则取项目根 /data（服务器部署需同步 data 目录）。
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// src/intent → src → coordinator-agent → 项目根 → /data
const DATA_DIR = process.env.DATA_DIR || path.resolve(__dirname, '..', '..', '..', 'data');

const TTL_MS = 5 * 60 * 1000; // 索引缓存 5 分钟
let cache = null;
let cacheAt = 0;

function safeList(dir) {
  try {
    return fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return [];
  }
}

function countMdFiles(dir) {
  try {
    return fs.readdirSync(dir).filter((f) => f.endsWith('.md')).length;
  } catch {
    return 0;
  }
}

/**
 * 获取项目索引（TTL 缓存）
 * @param {boolean} [force] 强制刷新
 */
export function getProjectIndex(force = false) {
  const now = Date.now();
  if (cache && !force && now - cacheAt < TTL_MS) return cache;

  const index = {
    dir: DATA_DIR,
    loaded: fs.existsSync(DATA_DIR),
    songs: [],
    novels: [],
    families: [],
    mvs: [],
  };

  // 歌曲: data/Lemong-data/*/
  const musicDir = path.join(DATA_DIR, 'Lemong-data');
  index.songs = safeList(musicDir)
    .filter((e) => e.isDirectory())
    .map((e) => e.name);

  // 小说: data/XujieWriter-data/*/（章节数 = {书}/章节/*.md）
  const writerDir = path.join(DATA_DIR, 'XujieWriter-data');
  index.novels = safeList(writerDir)
    .filter((e) => e.isDirectory())
    .map((e) => {
      const chaptersDir = path.join(writerDir, e.name, '章节');
      return { name: e.name, chapters: countMdFiles(chaptersDir) };
    });

  // 族谱: data/Zhupu-data/*/（排除 graph/export 等系统目录）
  const zhupuDir = path.join(DATA_DIR, 'Zhupu-data');
  const EXCLUDE = new Set(['graph', 'export']);
  index.families = safeList(zhupuDir)
    .filter((e) => e.isDirectory() && !EXCLUDE.has(e.name))
    .map((e) => e.name);

  // MV: data/Erhu-data/*/（排除 plans 计划目录）
  const singerDir = path.join(DATA_DIR, 'Erhu-data');
  index.mvs = safeList(singerDir)
    .filter((e) => e.isDirectory() && e.name !== 'plans')
    .map((e) => e.name);

  cache = index;
  cacheAt = now;
  return index;
}

/**
 * 索引 → 展示文本（注入对话 prompt / 微信回复）
 */
export function formatIndexText(index) {
  if (!index || !index.loaded) {
    return '（项目数据目录未同步到服务器，暂无索引）';
  }
  const lines = [];
  if (index.novels.length) {
    lines.push(`小说: ${index.novels.map((n) => `${n.name}(${n.chapters}章)`).join('、')}`);
  }
  if (index.songs.length) lines.push(`歌曲: ${index.songs.join('、')}`);
  if (index.mvs.length) lines.push(`MV: ${index.mvs.join('、')}`);
  if (index.families.length) lines.push(`族谱家族: ${index.families.join('、')}`);
  return lines.length ? lines.join('\n') : '（项目暂无已构建产物）';
}

/**
 * 族谱家族详情（成员数）
 * @param {string} name 家族名；为空则返回家族列表
 */
export function getFamilySummary(name) {
  const index = getProjectIndex();
  if (!name) return { families: index.families };
  const dir = path.join(DATA_DIR, 'Zhupu-data', name);
  try {
    const raw = fs.readFileSync(path.join(dir, '族谱.json'), 'utf8');
    const data = JSON.parse(raw);
    const members = data.members || data.characters || [];
    return { family: name, memberCount: members.length, found: true };
  } catch {
    return { family: name, found: false };
  }
}

export { DATA_DIR };
