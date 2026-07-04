# Публикация на GitHub Pages без .bat

Коротко: полностью без proxy это не будет стабильно работать. GitHub Pages — статический хостинг: он отдаёт HTML/CSS/JS, но не выполняет серверный код для скачивания чужих сайтов. Браузерный JavaScript не может обойти CORS сам.

Рабочая схема:

```text
GitHub Pages frontend -> внешний proxy -> сайт образовательной организации
```

## Вариант через Cloudflare Worker

1. Зайдите в Cloudflare Workers.
2. Создайте Worker.
3. Вставьте код из файла `cloudflare-worker-proxy.js`.
4. Опубликуйте Worker.
5. Скопируйте URL вида:

```text
https://edu-inspector-proxy.username.workers.dev/proxy
```

6. Откройте файл `config.js` и вставьте URL:

```js
window.INSPECTOR_CONFIG = {
  PROXY_ENDPOINT: 'https://edu-inspector-proxy.username.workers.dev/proxy'
};
```

7. Загрузите весь проект в GitHub Pages.

После этого сайт можно открыть обычной ссылкой GitHub Pages, и анализатор будет использовать внешний proxy вместо `node server.js`.

## Почему нельзя только GitHub Pages

GitHub Pages не запускает `server.js` и не поддерживает backend endpoint `/api/proxy`. Если оставить только `index.html`, браузер будет пытаться использовать публичные proxy вроде AllOrigins/Codetabs. Они часто падают или блокируются, поэтому анализ может показывать ошибку загрузки HTML.
