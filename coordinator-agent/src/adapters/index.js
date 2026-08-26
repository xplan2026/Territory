/**
 * 适配器分发中心（S1 修复：coordinator.js → getAdapter(agentId) 路由）
 *
 * 注册表：
 *   - music / singer / zhupu：可无头 CLI Agent（execute 真实调用 CLI）
 *   - writer：人控对话式 Agent（S3 决策选项 A — 任务落盘 + 老板确认回写）
 */

import { execute as executeMusic } from './music-adapter.js';
import { execute as executeSinger } from './singer-adapter.js';
import { execute as executeZhupu } from './zhupu-adapter.js';
import { execute as executeWriter, acknowledge as acknowledgeWriter } from './writer-adapter.js';
import { AGENT_ROOT } from './paths.js';

/** 适配器注册表 */
const ADAPTERS = {
  music: { execute: executeMusic },
  singer: { execute: executeSinger },
  zhupu: { execute: executeZhupu },
  writer: { execute: executeWriter, acknowledge: acknowledgeWriter },
};

/**
 * 获取 Agent 对应适配器
 * @param {string} agentId
 * @returns {{execute: Function, acknowledge?: Function}|null}
 */
export function getAdapter(agentId) {
  return ADAPTERS[agentId] || null;
}

/** 判断是否有可用适配器 */
export function hasAdapter(agentId) {
  return !!ADAPTERS[agentId];
}

export { AGENT_ROOT };
