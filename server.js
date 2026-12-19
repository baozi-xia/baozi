'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const CATALOG = require('./catalog.js');

const ROOT = __dirname;
const DATA_DIR = path.join(ROOT, 'data');
const USERS_FILE = path.join(DATA_DIR, 'users.json');
const ORDERS_FILE = path.join(DATA_DIR, 'orders.json');
const SESSIONS_FILE = path.join(DATA_DIR, 'sessions.json');
const PORT = Number(process.env.PORT || 3000);

const SESSION_COOKIE = 'bz_sid';
const SESSION_TTL = 7 * 24 * 60 * 60 * 1000;
const sessions = new Map();

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.htm': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.mp3': 'audio/mpeg',
  '.ico': 'image/x-icon',
  '.svg': 'image/svg+xml',
};

function ensureData() {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(USERS_FILE)) fs.writeFileSync(USERS_FILE, '[]', 'utf8');
  if (!fs.existsSync(ORDERS_FILE)) fs.writeFileSync(ORDERS_FILE, '[]', 'utf8');
  if (!fs.existsSync(SESSIONS_FILE)) fs.writeFileSync(SESSIONS_FILE, '{}', 'utf8');
}

function loadSessions() {
  const obj = readJson(SESSIONS_FILE);
  if (obj && typeof obj === 'object' && !Array.isArray(obj)) {
    Object.keys(obj).forEach(function (token) { sessions.set(token, obj[token]); });
  }
}

function saveSessions() {
  const obj = {};
  const now = Date.now();
  sessions.forEach(function (session, token) {
    if (session.expiresAt > now) obj[token] = session;
  });
  writeJson(SESSIONS_FILE, obj);
}

function readJson(file) {
  try {
    const raw = fs.readFileSync(file, 'utf8').trim();
    return raw ? JSON.parse(raw) : [];
  } catch (err) {
    console.error('[data] 读取失败:', file, err.message);
    return [];
  }
}

function writeJson(file, value) {
  const tmp = file + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(value, null, 2), 'utf8');
  fs.renameSync(tmp, file);
}

function hashPassword(password, salt) {
  return crypto.scryptSync(String(password), salt, 64).toString('hex');
}

function verifyPassword(password, salt, hash) {
  const actual = hashPassword(password, salt);
  const a = Buffer.from(actual, 'hex');
  const b = Buffer.from(hash, 'hex');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

function parseCookies(req) {
  const out = {};
  const raw = req.headers.cookie || '';
  raw.split(';').forEach((part) => {
    const idx = part.indexOf('=');
    if (idx === -1) return;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) out[key] = decodeURIComponent(val);
  });
  return out;
}

function getSessionUser(req) {
  const token = parseCookies(req)[SESSION_COOKIE];
  if (!token) return null;
  const session = sessions.get(token);
  if (!session) return null;
  if (Date.now() > session.expiresAt) {
    sessions.delete(token);
    saveSessions();
    return null;
  }
  const user = readJson(USERS_FILE).find((u) => u.id === session.userId);
  if (!user) return null;
  return { id: user.id, username: user.username, createdAt: user.createdAt };
}

function setSession(res, userId) {
  const token = crypto.randomBytes(32).toString('hex');
  sessions.set(token, { userId, expiresAt: Date.now() + SESSION_TTL });
  saveSessions();
  res.setHeader('Set-Cookie', [
    `${SESSION_COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${Math.floor(SESSION_TTL / 1000)}`,
  ]);
}

function clearSession(req, res) {
  const token = parseCookies(req)[SESSION_COOKIE];
  if (token) {
    sessions.delete(token);
    saveSessions();
  }
  res.setHeader('Set-Cookie', `${SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`);
}

function sendJson(res, status, data) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store',
  });
  res.end(body);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > 1024 * 1024) {
        reject(new Error('请求体过大'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf8');
      if (!raw) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch (err) {
        reject(new Error('请求体不是合法 JSON'));
      }
    });
    req.on('error', reject);
  });
}

function safeName(value, max = 40) {
  return String(value == null ? '' : value).trim().slice(0, max);
}

function validateItems(items) {
  if (!Array.isArray(items) || items.length === 0 || items.length > 50) return null;
  const clean = [];
  for (const item of items) {
    if (!item || typeof item !== 'object') return null;
    const name = safeName(item.name, 60);
    const count = Number(item.count);
    if (!name || !Number.isInteger(count) || count < 1 || count > 99) return null;
    const product = CATALOG.get(name);
    if (!product) return null;
    // 金额一律由服务端按商品目录计算，绝不采信前端传来的 price / subtotal
    const subtotal = CATALOG.lineTotal(name, count);
    clean.push({
      name,
      price: product.price,
      mode: product.mode,
      count,
      target: safeName(item.target, 30),
      subtotal: Math.round(subtotal * 100) / 100,
    });
  }
  return clean;
}

function makeOrderNo() {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  const stamp = `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`;
  return `BZ${stamp}${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
}

function wechatConfig() {
  return {
    appId: process.env.WECHAT_APP_ID || '',
    mchId: process.env.WECHAT_MCH_ID || '',
    apiKey: process.env.WECHAT_API_KEY || '',
    notifyUrl: process.env.WECHAT_NOTIFY_URL || '',
  };
}

function wechatReady() {
  const c = wechatConfig();
  return Boolean(c.appId && c.mchId && c.apiKey);
}

function wechatSign(params, apiKey) {
  const sorted = Object.keys(params)
    .filter((k) => params[k] !== undefined && params[k] !== null && String(params[k]) !== '')
    .sort()
    .map((k) => `${k}=${params[k]}`)
    .join('&');
  return crypto.createHash('md5').update(`${sorted}&key=${apiKey}`).digest('hex').toUpperCase();
}

function toXml(params) {
  const parts = Object.keys(params).map((key) => {
    const value = String(params[key]).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    return `<${key}><![CDATA[${value}]]></${key}>`;
  });
  return `<xml>${parts.join('')}</xml>`;
}

function parseXml(xml) {
  const out = {};
  const re = /<([\w_]+)>(?:<!\[CDATA\[([\s\S]*?)\]\]>|([^<]*))<\/\1>/g;
  let match;
  while ((match = re.exec(xml))) {
    out[match[1]] = match[2] != null ? match[2] : match[3];
  }
  return out;
}

async function wechatUnifiedOrder(order, req) {
  const c = wechatConfig();
  const notifyUrl = c.notifyUrl || `http://${req.headers.host}/api/pay/wechat/notify`;
  const params = {
    appid: c.appId,
    mch_id: c.mchId,
    nonce_str: crypto.randomBytes(16).toString('hex').toUpperCase(),
    body: `包子电竞订单 ${order.orderNo}`,
    out_trade_no: order.orderNo,
    total_fee: Math.round(order.amount * 100),
    spbill_create_ip: (req.socket.remoteAddress || '127.0.0.1').replace(/^::ffff:/, ''),
    notify_url: notifyUrl,
    trade_type: 'NATIVE',
  };
  params.sign = wechatSign(params, c.apiKey);

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const resp = await fetch('https://api.mch.weixin.qq.com/pay/unifiedorder', {
      method: 'POST',
      headers: { 'Content-Type': 'text/xml; charset=utf-8' },
      body: toXml(params),
      signal: controller.signal,
    });
    const text = await resp.text();
    const result = parseXml(text);
    if (result.return_code !== 'SUCCESS') throw new Error(result.return_msg || '微信支付返回异常');
    if (result.result_code !== 'SUCCESS') throw new Error(result.err_code_des || result.err_code || '下单失败');
    return { codeUrl: result.code_url || '', prepayId: result.prepay_id || '' };
  } finally {
    clearTimeout(timer);
  }
}

function serveStatic(req, res, pathname) {
  const safeRel = decodeURIComponent(pathname).replace(/^[/\\]+/, '');
  const filePath = path.resolve(ROOT, safeRel || 'index.html');
  // 禁止访问 data 目录及项目根目录以外的任何文件
  const inRoot = filePath === ROOT || filePath.startsWith(ROOT + path.sep);
  const inData = filePath.startsWith(DATA_DIR + path.sep);
  if (!inRoot || inData) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('404 Not Found');
    return;
  }
  fs.stat(filePath, (err, stat) => {
    if (err || !stat.isFile()) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('404 Not Found');
      return;
    }
    const ext = path.extname(filePath).toLowerCase();
    const headers = { 'Content-Type': MIME[ext] || 'application/octet-stream' };
    if (ext === '.html' || ext === '.htm') headers['Cache-Control'] = 'no-cache';
    res.writeHead(200, headers);
    fs.createReadStream(filePath).pipe(res);
  });
}

async function handleApi(req, res, pathname) {
  const method = req.method;

  if (pathname === '/api/health' && method === 'GET') {
    return sendJson(res, 200, { ok: true, time: Date.now() });
  }

  if (pathname === '/api/pay/config' && method === 'GET') {
    return sendJson(res, 200, { wechatConfigured: wechatReady(), alipayConfigured: false });
  }

  if (pathname === '/api/register' && method === 'POST') {
    const body = await readBody(req);
    const username = safeName(body.username, 20);
    const password = String(body.password || '');
    if (username.length < 2) return sendJson(res, 400, { error: '账号至少 2 个字符' });
    if (password.length < 6) return sendJson(res, 400, { error: '密码至少 6 位' });
    const users = readJson(USERS_FILE);
    if (users.some((u) => u.username === username)) return sendJson(res, 409, { error: '账号已存在' });
    const salt = crypto.randomBytes(16).toString('hex');
    const user = {
      id: crypto.randomUUID(),
      username,
      salt,
      passwordHash: hashPassword(password, salt),
      createdAt: Date.now(),
    };
    users.push(user);
    writeJson(USERS_FILE, users);
    setSession(res, user.id);
    return sendJson(res, 201, { user: { id: user.id, username: user.username } });
  }

  if (pathname === '/api/login' && method === 'POST') {
    const body = await readBody(req);
    const username = safeName(body.username, 20);
    const password = String(body.password || '');
    const users = readJson(USERS_FILE);
    const user = users.find((u) => u.username === username);
    if (!user || !verifyPassword(password, user.salt, user.passwordHash)) {
      return sendJson(res, 401, { error: '账号或密码错误' });
    }
    setSession(res, user.id);
    return sendJson(res, 200, { user: { id: user.id, username: user.username } });
  }

  if (pathname === '/api/logout' && method === 'POST') {
    clearSession(req, res);
    return sendJson(res, 200, { ok: true });
  }

  if (pathname === '/api/me' && method === 'GET') {
    const user = getSessionUser(req);
    if (!user) return sendJson(res, 401, { error: '未登录' });
    return sendJson(res, 200, { user });
  }

  if (pathname === '/api/orders' && method === 'POST') {
    const user = getSessionUser(req);
    if (!user) return sendJson(res, 401, { error: '请先登录再下单' });
    const body = await readBody(req);
    const items = validateItems(body.items);
    if (!items) return sendJson(res, 400, { error: '购物车内容不合法' });
    const amount = Math.round(items.reduce((sum, i) => sum + i.subtotal, 0) * 100) / 100;
    if (amount <= 0) return sendJson(res, 400, { error: '订单金额必须大于 0' });
    const order = {
      orderNo: makeOrderNo(),
      userId: user.id,
      username: user.username,
      items,
      amount,
      paymentMethod: safeName(body.paymentMethod, 20) || 'weixin',
      status: 'pending',
      createdAt: Date.now(),
      paidAt: null,
      transactionId: null,
    };
    const orders = readJson(ORDERS_FILE);
    orders.push(order);
    writeJson(ORDERS_FILE, orders);
    return sendJson(res, 201, { order: { ...order, salt: undefined, passwordHash: undefined } });
  }

  if (pathname === '/api/orders' && method === 'GET') {
    const user = getSessionUser(req);
    if (!user) return sendJson(res, 401, { error: '请先登录' });
    const orders = readJson(ORDERS_FILE).filter((o) => o.userId === user.id);
    return sendJson(res, 200, { orders });
  }

  if (pathname === '/api/pay/wechat/create' && method === 'POST') {
    const user = getSessionUser(req);
    if (!user) return sendJson(res, 401, { error: '请先登录' });
    const body = await readBody(req);
    const orderNo = safeName(body.orderNo, 40);
    const orders = readJson(ORDERS_FILE);
    const order = orders.find((o) => o.orderNo === orderNo && o.userId === user.id);
    if (!order) return sendJson(res, 404, { error: '订单不存在' });
    if (order.status === 'paid') return sendJson(res, 200, { orderNo, status: 'paid', message: '订单已支付' });

    if (!wechatReady()) {
      return sendJson(res, 200, {
        mode: 'manual',
        orderNo,
        amount: order.amount,
        message: '微信支付商户参数未配置，当前使用收款码 + 客服派单模式。',
      });
    }
    try {
      const result = await wechatUnifiedOrder(order, req);
      return sendJson(res, 200, {
        mode: 'wechat',
        orderNo,
        amount: order.amount,
        codeUrl: result.codeUrl,
        prepayId: result.prepayId,
      });
    } catch (err) {
      return sendJson(res, 502, { error: `微信支付下单失败：${err.message}` });
    }
  }

  if (pathname === '/api/pay/wechat/notify' && method === 'POST') {
    const chunks = [];
    req.on('data', (chunk) => chunks.push(chunk));
    await new Promise((resolve, reject) => {
      req.on('end', resolve);
      req.on('error', reject);
    });
    const xml = Buffer.concat(chunks).toString('utf8');
    const data = parseXml(xml);
    const sign = data.sign;
    delete data.sign;
    const expected = wechatSign(data, wechatConfig().apiKey);
    // 未配置商户参数时不接受任何支付回调，避免空 key 造成验签失效
    const configured = wechatReady();
    let ok = configured && sign === expected && data.result_code === 'SUCCESS';
    if (ok) {
      const orders = readJson(ORDERS_FILE);
      const order = orders.find((o) => o.orderNo === data.out_trade_no);
      // 必须核对回调金额与订单金额（微信金额单位为分）
      const paidFee = Number(data.total_fee);
      if (!order || order.status === 'paid' || !Number.isFinite(paidFee)
          || Math.round(order.amount * 100) !== paidFee) {
        ok = false;
      }
      if (ok) {
        order.status = 'paid';
        order.paidAt = Date.now();
        order.transactionId = data.transaction_id || '';
        writeJson(ORDERS_FILE, orders);
      }
    }
    res.writeHead(200, { 'Content-Type': 'text/xml; charset=utf-8' });
    res.end(toXml({ return_code: ok ? 'SUCCESS' : 'FAIL', return_msg: ok ? 'OK' : '签名或金额校验失败' }));
    return;
  }

  return sendJson(res, 404, { error: '接口不存在' });
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
    const pathname = url.pathname;
    if (pathname.startsWith('/api/')) {
      await handleApi(req, res, pathname);
    } else {
      serveStatic(req, res, pathname);
    }
  } catch (err) {
    console.error('[server]', err.message);
    if (!res.headersSent) sendJson(res, 500, { error: '服务端错误' });
    else res.end();
  }
});

ensureData();
loadSessions();
server.listen(PORT, () => {
  console.log(`包子电竞本地服务已启动：http://localhost:${PORT}`);
  console.log(`数据文件：${USERS_FILE} / ${ORDERS_FILE}`);
  if (wechatReady()) console.log('微信支付：已配置商户参数');
  else console.log('微信支付：未配置环境变量，当前使用收款码 + 客服派单模式');
});
