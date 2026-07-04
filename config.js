/*
 * Настройки для публикации на GitHub Pages.
 *
 * GitHub Pages отдаёт только статические файлы и не может сам скачать HTML чужого сайта.
 * Чтобы анализатор работал по обычной ссылке, укажите URL внешнего proxy.
 *
 * Пример после публикации Cloudflare Worker:
 * PROXY_ENDPOINT: 'https://edu-inspector-proxy.yourname.workers.dev/proxy'
 */
window.INSPECTOR_CONFIG = {
  PROXY_ENDPOINT: ''
};
