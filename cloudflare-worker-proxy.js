/*
 * Cloudflare Worker proxy для Инспектора сайта ОО.
 * Нужен для публикации фронтенда на GitHub Pages без запуска .bat или node server.js.
 *
 * Endpoint после публикации нужно прописать в config.js:
 * window.INSPECTOR_CONFIG = {
 *   PROXY_ENDPOINT: 'https://your-worker.yourname.workers.dev/proxy'
 * };
 */

const ALLOWED_ORIGINS = [
  '*'
  // Лучше заменить '*' на адрес своего GitHub Pages:
  // 'https://username.github.io'
];

function corsHeaders(request) {
  const origin = request.headers.get('Origin') || '*';
  const allowOrigin = ALLOWED_ORIGINS.includes('*') || ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0];

  return {
    'Access-Control-Allow-Origin': allowOrigin,
    'Access-Control-Allow-Methods': 'GET, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Vary': 'Origin'
  };
}

function json(data, status, request) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      ...corsHeaders(request),
      'Content-Type': 'application/json; charset=utf-8'
    }
  });
}

export default {
  async fetch(request) {
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: corsHeaders(request) });
    }

    const currentUrl = new URL(request.url);
    if (currentUrl.pathname !== '/proxy' && currentUrl.pathname !== '/') {
      return json({ error: 'Используйте /proxy?url=https://example.edu/sveden/' }, 404, request);
    }

    const rawTarget = currentUrl.searchParams.get('url');
    if (!rawTarget) {
      return json({ error: 'Не передан параметр url.' }, 400, request);
    }

    let target;
    try {
      target = new URL(rawTarget);
      if (!['http:', 'https:'].includes(target.protocol)) {
        throw new Error('Разрешены только http и https URL.');
      }
    } catch (error) {
      return json({ error: 'Некорректный URL.' }, 400, request);
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort('timeout'), 30000);

    try {
      const response = await fetch(target.toString(), {
        redirect: 'follow',
        signal: controller.signal,
        headers: {
          'User-Agent': 'Mozilla/5.0 EduInspector/1.0 educational-site-audit',
          'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
          'Accept-Language': 'ru-RU,ru;q=0.9,en;q=0.7'
        }
      });

      const html = await response.text();
      return json({
        ok: response.ok,
        status: response.status,
        url: target.toString(),
        finalUrl: response.url,
        html
      }, 200, request);
    } catch (error) {
      const message = error.name === 'AbortError' || String(error).includes('timeout')
        ? 'Сайт не ответил за 30 секунд.'
        : error.message;
      return json({ error: message }, 502, request);
    } finally {
      clearTimeout(timer);
    }
  }
};
