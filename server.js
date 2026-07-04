const http = require('http');
const fs = require('fs');
const path = require('path');
const { URL } = require('url');

const PORT = process.env.PORT || 3000;
const ROOT = __dirname;
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.svg': 'image/svg+xml'
};

function send(res, status, body, type = 'text/plain; charset=utf-8') {
  res.writeHead(status, {
    'Content-Type': type,
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type'
  });
  res.end(body);
}

function safeStaticPath(urlPath) {
  const decoded = decodeURIComponent(urlPath.split('?')[0]);
  const filePath = decoded === '/' ? '/index.html' : decoded;
  const normalized = path.normalize(filePath).replace(/^([.][.][\/\\])+/, '');
  return path.join(ROOT, normalized);
}

async function proxyRequest(req, res) {
  const requestUrl = new URL(req.url, `http://localhost:${PORT}`);
  const rawTarget = requestUrl.searchParams.get('url');

  if (!rawTarget) {
    send(res, 400, JSON.stringify({ error: 'Не передан параметр url.' }), 'application/json; charset=utf-8');
    return;
  }

  let target;
  try {
    target = new URL(rawTarget);
    if (!['http:', 'https:'].includes(target.protocol)) {
      throw new Error('Разрешены только http и https.');
    }
  } catch (error) {
    send(res, 400, JSON.stringify({ error: 'Некорректный URL.' }), 'application/json; charset=utf-8');
    return;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 30000);

  try {
    const response = await fetch(target.toString(), {
      signal: controller.signal,
      redirect: 'follow',
      headers: {
        'User-Agent': 'Mozilla/5.0 WebInspectorOO/1.0 educational-audit',
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'Accept-Language': 'ru-RU,ru;q=0.9,en;q=0.7'
      }
    });

    const html = await response.text();
    send(res, 200, JSON.stringify({
      url: target.toString(),
      finalUrl: response.url,
      status: response.status,
      ok: response.ok,
      html
    }), 'application/json; charset=utf-8');
  } catch (error) {
    send(res, 502, JSON.stringify({
      error: error.name === 'AbortError' ? 'Сайт не ответил за 30 секунд.' : error.message
    }), 'application/json; charset=utf-8');
  } finally {
    clearTimeout(timer);
  }
}

const server = http.createServer(async (req, res) => {
  if (req.method === 'OPTIONS') {
    send(res, 204, '');
    return;
  }

  if (req.url.startsWith('/api/proxy')) {
    await proxyRequest(req, res);
    return;
  }

  const filePath = safeStaticPath(req.url);
  if (!filePath.startsWith(ROOT)) {
    send(res, 403, 'Forbidden');
    return;
  }

  fs.readFile(filePath, (error, data) => {
    if (error) {
      send(res, 404, 'Not found');
      return;
    }

    const ext = path.extname(filePath).toLowerCase();
    send(res, 200, data, MIME[ext] || 'application/octet-stream');
  });
});

server.listen(PORT, () => {
  console.log(`Инспектор сайта ОО запущен: http://localhost:${PORT}`);
});
