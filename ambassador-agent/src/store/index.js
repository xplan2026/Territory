/**
 * 存储层选择器 — 有 DATABASE_URL 用 PG，否则退回 JSON（本地开发）
 */
import path from 'path';
import { fileURLToPath } from 'url';
import { PgStore } from './pg.js';
import { JsonStore } from './json.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export async function createStore(env = process.env) {
  const dbUrl = env.DATABASE_URL;

  if (dbUrl) {
    const store = new PgStore(dbUrl);
    try {
      await store.init();
      await store.ping();
      console.log('[store] PostgreSQL connected');
      return { store, mode: 'pg' };
    } catch (err) {
      console.error('[store] PG init failed:', err.message);
      throw new Error(`DATABASE_URL 已配置但无法连接 PG: ${err.message}`);
    }
  }

  const dir = env.AMBASSADOR_DATA_DIR || path.resolve(__dirname, '../../../data/Ambassador-data');
  const store = new JsonStore(dir);
  console.log(`[store] JSON fallback mode (dir: ${dir})`);
  return { store, mode: 'json' };
}
