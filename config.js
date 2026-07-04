/*
 * Настройки proxy для опубликованного сайта.
 *
 * Вариант для хостинга с PHP, который стабильно работает в РФ:
 * 1. Разместите proxy.php рядом с index.html.
 * 2. Оставьте PROXY_ENDPOINT: 'proxy.php'.
 * 3. Открывайте сайт по обычной ссылке хостинга.
 *
 * GitHub Pages НЕ запускает PHP, поэтому для GitHub Pages нужен отдельный внешний proxy.
 */
window.INSPECTOR_CONFIG = {
  PROXY_ENDPOINT: 'proxy.php'
};
