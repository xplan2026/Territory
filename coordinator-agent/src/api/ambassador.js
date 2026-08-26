/**
 * Ambassador 代理路由
 *
 * 将 Admin-UI 对 Ambassador 的请求代理到独立进程（localhost:5757）：
 *  - Coordinator 承载 JWT 认证与对外 HTTP
 *  - Ambassador 独立进程负责 A2A 应答与数据存储
 *
 * 挂载: /admin/ambassador/*
 */

import { Router } from 'express';

const AMBASSADOR_INTERNAL_URL = process.env.AMBASSADOR_INTERNAL_URL || 'http://127.0.0.1:5757';
const AMBASSADOR_ADMIN_TOKEN = process.env.AMBASSADOR_ADMIN_TOKEN || '';

export const ambassadorRouter = Router();

/** 代理到 Ambassador 内部 admin API */
async function proxy(req, res, next) {
  try {
    const url = `${AMBASSADOR_INTERNAL_URL}${req.originalUrl.replace(/^\/admin\/ambassador/, '/admin')}`;
    const headers = { 'Content-Type': 'application/json' };
    if (AMBASSADOR_ADMIN_TOKEN) headers['x-ambassador-admin'] = AMBASSADOR_ADMIN_TOKEN;

    const upstream = await fetch(url, {
      method: req.method,
      headers,
      body: ['GET', 'HEAD'].includes(req.method) ? undefined : JSON.stringify(req.body || {}),
    });

    const text = await upstream.text();
    res.status(upstream.status);
    res.set('Content-Type', 'application/json');
    res.send(text);
  } catch (err) {
    next(err);
  }
}

// 所有 /admin/ambassador/* 子路径转发到 Ambassador /admin/*
ambassadorRouter.all('/*', proxy);
// 根路径转发（兼容 /admin/ambassador 精确匹配）
ambassadorRouter.all('/', proxy);
