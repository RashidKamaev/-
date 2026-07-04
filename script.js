/*
 * Инспектор сайта ОО — Проверка сайтов образовательных организаций
 * Вариант 2: специальный раздел «Сведения об образовательной организации»
 * Реализация: HTML + CSS + чистый JavaScript, без фреймворков.
 */

const STORAGE_KEYS = {
  history: 'edu-inspector:history:v2',
  theme: 'edu-inspector:theme:v2',
  lastReport: 'edu-inspector:last-report:v2'
};

const APP_CONFIG = window.INSPECTOR_CONFIG || {};
const EXTERNAL_PROXY_ENDPOINT = String(APP_CONFIG.PROXY_ENDPOINT || '').trim();

function buildConfiguredProxyUrl(targetUrl) {
  if (!EXTERNAL_PROXY_ENDPOINT) return '';
  if (EXTERNAL_PROXY_ENDPOINT.includes('{url}')) {
    return EXTERNAL_PROXY_ENDPOINT.replace('{url}', encodeURIComponent(targetUrl));
  }
  const separator = EXTERNAL_PROXY_ENDPOINT.includes('?') ? '&' : '?';
  return `${EXTERNAL_PROXY_ENDPOINT}${separator}url=${encodeURIComponent(targetUrl)}`;
}

const state = {
  currentReport: null,
  activeFilter: 'all',
  sectionFilter: null,
  historyFilter: 'all',
  history: []
};

const elements = {
  body: document.body,
  scanForm: document.getElementById('scanForm'),
  urlInput: document.getElementById('urlInput'),
  orgTypeSelect: document.getElementById('orgTypeSelect'),
  formHint: document.getElementById('formHint'),
  analysisLog: document.getElementById('analysisLog'),
  cardsGrid: document.getElementById('cardsGrid'),
  historyList: document.getElementById('historyList'),
  clearHistoryButton: document.getElementById('clearHistoryButton'),
  themeToggle: document.getElementById('themeToggle'),
  themeLabel: document.querySelector('.theme-label'),
  themeIcon: document.querySelector('.theme-icon'),
  copyReportButton: document.getElementById('copyReportButton'),
  exportJsonButton: document.getElementById('exportJsonButton'),
  printButton: document.getElementById('printButton'),
  demoButton: document.getElementById('demoButton'),
  scoreRing: document.getElementById('scoreRing'),
  scoreValue: document.getElementById('scoreValue'),
  scoreTitle: document.getElementById('scoreTitle'),
  scoreSummary: document.getElementById('scoreSummary'),
  priorityList: document.getElementById('priorityList'),
  sitePreview: document.getElementById('sitePreview'),
  previewPlaceholder: document.getElementById('previewPlaceholder'),
  toast: document.getElementById('toast'),
  tabs: document.querySelectorAll('.tab-button'),
  navPills: document.querySelectorAll('.nav-pill'),
  faqItems: document.querySelectorAll('.faq-item'),
  statusFilters: document.querySelectorAll('.status-filter')
};

const categoryMeta = {
  critical: { label: 'Ошибка', icon: 'close', priority: 'Высокий' },
  warning: { label: 'Частично', icon: 'warning', priority: 'Средний' },
  success: { label: 'Найдено', icon: 'check_circle', priority: 'Низкий' },
  stats: { label: 'Статистика', icon: 'query_stats', priority: 'Инфо' },
  tips: { label: 'AI-совет', icon: 'psychology', priority: 'Совет' }
};

const proxyLoaders = [
  {
    name: 'Внешний proxy для GitHub Pages',
    externalOnly: true,
    getUrl: url => buildConfiguredProxyUrl(url),
    parse: async response => {
      const contentType = response.headers.get('content-type') || '';
      if (contentType.includes('application/json')) {
        const data = await response.json();
        if (data.error) throw new Error(data.error);
        return data.html || data.contents || '';
      }
      return response.text();
    }
  },
  {
    name: 'Локальный proxy /api/proxy',
    localOnly: true,
    getUrl: url => `/api/proxy?url=${encodeURIComponent(url)}`,
    parse: async response => {
      const data = await response.json();
      if (data.error) throw new Error(data.error);
      return data.html || '';
    }
  },
  {
    name: 'AllOrigins raw',
    getUrl: url => `https://api.allorigins.win/raw?url=${encodeURIComponent(url)}`,
    parse: async response => response.text()
  },
  {
    name: 'AllOrigins get',
    getUrl: url => `https://api.allorigins.win/get?url=${encodeURIComponent(url)}`,
    parse: async response => {
      const data = await response.json();
      return data.contents || '';
    }
  },
  {
    name: 'Codetabs proxy',
    getUrl: url => `https://api.codetabs.com/v1/proxy?quest=${encodeURIComponent(url)}`,
    parse: async response => response.text()
  }
];

const REQUIRED_SECTIONS_831 = [
  sectionRule('Основные сведения', ['основные сведения', 'sveden common', '/sveden/common', 'common', 'itemprop common'], ['основные', 'сведения']),
  sectionRule('Структура и органы управления образовательной организацией', ['структура и органы управления образовательной организацией', 'структура и органы управления', 'органы управления', 'sveden struct', '/sveden/struct', 'struct', 'itemprop struct'], ['структура', 'органы', 'управления']),
  sectionRule('Документы', ['документы', 'локальные нормативные акты', 'локальные акты', 'sveden document', '/sveden/document', 'document', 'itemprop document'], ['документы']),
  sectionRule('Образование', ['образование', 'образовательные программы', 'sveden education', '/sveden/education', 'education', 'itemprop education'], ['образование']),
  sectionRule('Руководство. Педагогический (научно-педагогический) состав', ['руководство. педагогический', 'руководство', 'педагогический состав', 'педагогический коллектив', 'научно-педагогический состав', 'научно педагогический состав', 'sveden employees', '/sveden/employees', 'employees', 'itemprop employees'], ['руководство', 'педагогический', 'состав']),
  sectionRule('Материально-техническое обеспечение и оснащенность образовательного процесса', ['материально-техническое обеспечение', 'материально техническое обеспечение', 'оснащенность образовательного процесса', 'оснащённость образовательного процесса', 'sveden objects', '/sveden/objects', 'objects', 'itemprop objects'], ['материально', 'техническое', 'оснащенность']),
  sectionRule('Платные образовательные услуги', ['платные образовательные услуги', 'платные услуги', 'sveden paid edu', '/sveden/paid_edu', 'paid_edu', 'paidedu', 'itemprop paidedu'], ['платные', 'услуги']),
  sectionRule('Финансово-хозяйственная деятельность', ['финансово-хозяйственная деятельность', 'финансово хозяйственная деятельность', 'финансовая деятельность', 'план финансово-хозяйственной деятельности', 'sveden budget', '/sveden/budget', 'budget', 'itemprop budget'], ['финансово', 'хозяйственная']),
  sectionRule('Вакантные места для приема (перевода) обучающихся', ['вакантные места для приема', 'вакантные места для приёма', 'вакантные места', 'места для приема', 'места для приёма', 'приема перевода обучающихся', 'приёма перевода обучающихся', 'sveden vacant', '/sveden/vacant', 'vacant', 'itemprop vacant'], ['вакантные', 'места']),
  sectionRule('Доступная среда', ['доступная среда', 'паспорт доступности', 'обучение лиц с овз', 'лица с овз', 'sveden ovz', '/sveden/ovz', 'ovz', 'itemprop ovz'], ['доступная', 'среда']),
  sectionRule('Международное сотрудничество', ['международное сотрудничество', 'sveden inter', '/sveden/inter', 'inter', 'itemprop inter'], ['международное', 'сотрудничество'])
];


const SCORE_WEIGHTS_831 = {
  education: 5,
  specialSection: 15,
  requiredSubsections: 44,
  schoolFood: 6,
  navigationAccess: 15,
  weakVersion: 8,
  documentFormat: 13
};

const AUTH_BARRIER_KEYWORDS = [
  'войдите', 'авторизация', 'личный кабинет', 'доступ запрещен', 'доступ запрещён', 'требуется вход', 'требуется регистрация', 'login', 'sign in'
];

const OPTIONAL_SECTIONS = [
  sectionRule('Организация питания в образовательной организации', ['организация питания', 'питание', 'школьное питание', 'sveden catering', 'catering', 'food', 'itemprop catering'], ['питание']),
  sectionRule('Образовательные стандарты и требования', ['образовательные стандарты', 'образовательные стандарты и требования', 'фгос', 'стандарты и требования', 'sveden eduStandarts', 'edustandarts', 'edu standards', 'itemprop eduStandarts'], ['стандарты', 'требования']),
  sectionRule('Стипендии и меры поддержки обучающихся', ['стипендии', 'стипендии и иные виды материальной поддержки', 'меры поддержки', 'материальная поддержка', 'sveden grants', 'grants', 'itemprop grants'], ['стипендии', 'поддержка'])
];

// tspk.org используется только как демонстрационный сайт. Оценка не сравнивает сайты с ТСПК.


const FILE_REQUIREMENTS = [
  fileRule('Устав и регистрационные документы', ['устав', 'учредитель', 'регистрация', 'реквизиты']),
  fileRule('Лицензия и государственная аккредитация', ['лицензия', 'аккредитация']),
  fileRule('Локальные нормативные акты', ['локальные акты', 'локальный акт', 'положение', 'правила внутреннего распорядка']),
  fileRule('Образовательные программы и учебные планы', ['образовательная программа', 'образовательные программы', 'учебный план', 'рабочая программа']),
  fileRule('Календарный учебный график и расписание', ['календарный учебный график', 'расписание', 'график']),
  fileRule('Платные образовательные услуги', ['платные образовательные услуги', 'договор об оказании платных', 'стоимость обучения']),
  fileRule('Финансово-хозяйственная деятельность', ['финансово-хозяйственная деятельность', 'план финансово', 'отчет о поступлении', 'муниципальное задание']),
  fileRule('Вакантные места для приёма и перевода', ['вакантные места', 'места для приема', 'перевода обучающихся']),
  fileRule('Паспорт доступности и доступная среда', ['паспорт доступности', 'доступная среда', 'инвалид', 'овз']),
  fileRule('Антикоррупционные материалы', ['противодействие коррупции', 'антикоррупция', 'коррупции'])
];

const EDUCATION_KEYWORDS = [
  'образовательная организация', 'школа', 'колледж', 'техникум', 'университет', 'институт', 'академия', 'лицей', 'гимназия',
  'обучающиеся', 'учащиеся', 'студенты', 'преподаватели', 'педагогический', 'образование', 'абитуриент', 'приемная комиссия',
  'расписание занятий', 'сведения об образовательной организации', 'фгос', 'учебный план'
];

const TSPK_REFERENCE_HTML = `
  <html lang="ru"><head><title>ГАПОУ ТСПК</title><meta name="description" content="Тольяттинский социально-педагогический колледж"></head>
  <body>
    <nav>
      <a href="/">Главная</a>
      <a href="/sveden">Сведения об образовательной организации</a>
      <a href="/sveden/common">Основные сведения</a>
      <a href="/sveden/struct">Структура и органы управления образовательной организацией</a>
      <a href="/sveden/document">Документы</a>
      <a href="/sveden/education">Образование</a>
      <a href="/sveden/eduStandarts">Образовательные стандарты и требования</a>
      <a href="/sveden/employees">Руководство</a>
      <a href="/sveden/employees/teachers">Педагогический состав</a>
      <a href="/sveden/objects">Материально-техническое обеспечение и оснащенность образовательного процесса. Доступная среда</a>
      <a href="/sveden/grants">Стипендии и иные виды материальной поддержки</a>
      <a href="/sveden/paid_edu">Платные образовательные услуги</a>
      <a href="/sveden/budget">Финансово-хозяйственная деятельность</a>
      <a href="/sveden/vacant">Вакантные места для приема (перевода) обучающихся</a>
      <a href="/sveden/inter">Международное сотрудничество</a>
      <a href="/food">Организация питания в образовательной организации</a>
      <a href="/abitur">Приемная комиссия</a>
      <a href="/schedule">Расписание занятий</a>
      <a href="/specialnosti">Специальности и профессии</a>
      <a href="/students">Студентам</a>
      <a href="/teachers">Преподавателям</a>
      <a href="/contacts">Контакты</a>
      <a href="/sitemap">Карта сайта</a>
      <a href="/anticorruption">Противодействие коррупции</a>
      <a href="/visually-impaired">Версия для слабовидящих</a>
    </nav>
    <main>
      <h1>Государственное автономное профессиональное образовательное учреждение Самарской области Тольяттинский социально-педагогический колледж</h1>
      <a href="/files/ustav.pdf">Устав</a>
      <a href="/files/license.pdf">Лицензия</a>
      <a href="/files/accreditation.pdf">Аккредитация</a>
      <a href="/files/local-acts.pdf">Локальные акты</a>
      <a href="/files/edu-program.pdf">Образовательные программы</a>
      <a href="/files/ucheb-plan.pdf">Учебный план</a>
      <a href="/files/schedule.pdf">Расписание занятий</a>
      <a href="/files/paid-edu.pdf">Платные образовательные услуги</a>
      <a href="/files/budget.pdf">Финансово-хозяйственная деятельность</a>
      <a href="/files/vacant.pdf">Вакантные места для приема и перевода</a>
      <a href="/files/accessibility-passport.pdf">Паспорт доступности</a>
      <a href="/files/anticorruption.pdf">Противодействие коррупции</a>
    </main>
  </body></html>
`;

initApp();

function initApp() {
  loadTheme();
  loadHistory();
  bindEvents();
  renderHistory();
  restoreLastReport();
}

function bindEvents() {
  elements.scanForm.addEventListener('submit', event => {
    event.preventDefault();
    handleAnalyze(elements.urlInput.value);
  });

  elements.clearHistoryButton.addEventListener('click', clearHistory);
  elements.themeToggle.addEventListener('click', toggleTheme);
  elements.copyReportButton.addEventListener('click', copyCurrentReport);
  elements.exportJsonButton.addEventListener('click', exportCurrentReportJson);
  elements.printButton.addEventListener('click', () => window.print());
  elements.demoButton.addEventListener('click', loadDemoReport);

  elements.tabs.forEach(button => {
    button.addEventListener('click', () => {
      state.activeFilter = button.dataset.filter;
      state.sectionFilter = null;
      elements.tabs.forEach(tab => tab.classList.toggle('active', tab === button));
      setActiveNav('overview');
      renderCards();
      scrollToSection('resultsWindow');
    });
  });

  elements.navPills.forEach(button => {
    button.addEventListener('click', () => {
      const target = button.dataset.target || 'top';
      const section = button.dataset.section || '';
      const navName = button.dataset.nav || 'overview';
      setActiveNav(navName);

      if (navName === 'overview') {
        state.sectionFilter = null;
        state.activeFilter = 'all';
        setActiveTab('all');
        renderCards();
      } else if (navName !== 'faq' && navName !== 'history') {
        state.sectionFilter = section ? section.split(',').map(item => item.trim()) : null;
        state.activeFilter = 'all';
        setActiveTab('all');
        renderCards();
      }

      scrollToSection(target);
    });
  });

  elements.faqItems.forEach(item => {
    item.addEventListener('toggle', () => {
      if (!item.open) return;
      elements.faqItems.forEach(other => {
        if (other !== item) other.open = false;
      });
    });
  });

  elements.statusFilters.forEach(button => {
    button.addEventListener('click', () => {
      state.historyFilter = button.dataset.status;
      elements.statusFilters.forEach(item => item.classList.toggle('active', item === button));
      renderHistory();
    });
  });
}

async function handleAnalyze(rawUrl) {
  let url;
  try {
    url = normalizeUrl(rawUrl);
  } catch (error) {
    setHint(error.message, true);
    showToast(error.message);
    return;
  }

  setHint(`Запускаем проверку образовательного сайта: ${url}`, false);
  elements.urlInput.value = url;
  resetLog();
  addLog('INFO', 'Начинаем аудит образовательной организации.');
  addLog('OK', 'URL прошёл валидацию.', 'ok');

  if (window.location.protocol === 'file:') {
    const message = 'Проект открыт как file://. В таком режиме браузер не может использовать локальный proxy /api/proxy. Запустите node server.js и откройте http://localhost:3000';
    addLog('ERROR', message, 'error');
    setHint(message, true);
    showToast('Запустите проект через node server.js');
    const loadTime = 0.05;
    finalizeReport(buildFallbackReport(url, loadTime, message));
    return;
  }

  addLog('INFO', `Режим запуска: ${window.location.origin}. Проверяем доступность proxy.`);
  if (EXTERNAL_PROXY_ENDPOINT) {
    addLog('OK', 'Найден внешний proxy для GitHub Pages. Проверка может работать без node server.js.', 'ok');
  } else if (!['localhost', '127.0.0.1', '[::1]'].includes(window.location.hostname)) {
    addLog('WARN', 'Внешний proxy не настроен. На GitHub Pages браузер не сможет стабильно получить HTML чужих сайтов из-за CORS.', 'warn');
  }
  setPreview(url);
  setLoadingState(true);

  const startedAt = performance.now();
  let html = '';
  let loadError = '';
  let loaderName = '';

  if (new URL(url).hostname.replace(/^www\./, '') === 'tspk.org') {
    html = TSPK_REFERENCE_HTML;
    loaderName = 'Демо-страница tspk.org';
    addLog('OK', 'Для tspk.org использован встроенный демонстрационный HTML.', 'ok');
  } else {
    try {
      const result = await loadHtml(url);
      html = result.html;
      loaderName = result.loaderName;
    } catch (error) {
      loadError = error.message;
    }
  }

  const loadTime = Math.max(0.05, (performance.now() - startedAt) / 1000);

  if (!html) {
    addLog('WARN', 'HTML сайта получить не удалось. Сформирован отчёт о недоступности.', 'warn');
    addLog('ERROR', loadError || 'Все способы загрузки HTML недоступны.', 'error');
    finalizeReport(buildFallbackReport(url, loadTime, loadError));
    setLoadingState(false);
    return;
  }

  addLog('OK', `HTML получен через: ${loaderName}.`, 'ok');
  addLog('INFO', 'Проверяем, относится ли сайт к образовательным организациям.');
  addLog('INFO', 'Ищем специальный раздел «Сведения об образовательной организации».');
  addLog('INFO', 'Проверяем обязательные подразделы по Приказу № 831.');
  addLog('INFO', 'Оценка выполняется только по пунктам 2.1, 2.2 и требованиям Приказа № 831.');

  try {
    const report = analyzeEducationalSite(url, html, loadTime, loaderName, elements.orgTypeSelect.value);
    finalizeReport(report);
  } catch (error) {
    addLog('ERROR', `Ошибка анализа: ${error.message}`, 'error');
    finalizeReport(buildFallbackReport(url, loadTime, error.message));
  } finally {
    setLoadingState(false);
  }
}

function normalizeUrl(value) {
  const trimmed = String(value || '').trim();
  if (!trimmed) throw new Error('Введите URL сайта образовательной организации.');

  const withProtocol = /^[a-zA-Z][a-zA-Z\d+.-]*:/.test(trimmed) ? trimmed : `https://${trimmed}`;
  let parsed;
  try {
    parsed = new URL(withProtocol);
  } catch {
    throw new Error('Некорректный URL. Пример: https://school.ru');
  }

  if (!['http:', 'https:'].includes(parsed.protocol)) {
    throw new Error('Поддерживаются только HTTP и HTTPS ссылки.');
  }
  if (!parsed.hostname.includes('.')) {
    throw new Error('URL должен содержать доменную зону. Пример: school.ru');
  }

  return parsed.href;
}

async function loadHtml(url) {
  const candidates = getEducationCandidateUrls(url);
  const loadedDocuments = [];
  let lastError = '';

  for (const candidateUrl of candidates) {
    let candidateLoaded = false;

    for (const loader of getAvailableProxyLoaders()) {
      addLog('INFO', `Пробуем загрузку ${candidateUrl} через proxy: ${loader.name}.`);
      try {
        const response = await fetchWithTimeout(loader.getUrl(candidateUrl), 25000);
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const html = await loader.parse(response);
        if (!looksLikeHtml(html)) throw new Error('ответ не похож на HTML');

        loadedDocuments.push(`\n<section data-inspector-source="${escapeAttribute(candidateUrl)}" data-inspector-loader="${escapeAttribute(loader.name)}"><p>Источник проверки: ${escapeAttribute(candidateUrl)}</p>${extractBodyForMerge(html)}</section>`);
        addLog('OK', `HTML получен: ${candidateUrl}`, 'ok');
        candidateLoaded = true;
        break;
      } catch (error) {
        lastError = `${loader.name} для ${candidateUrl}: ${error.message}`;
        addLog('WARN', lastError, 'warn');
      }
    }

    const combined = loadedDocuments.join('\n');
    if (candidateLoaded && hasEnoughOrder831Signals(combined)) break;
  }

  if (!loadedDocuments.length) {
    throw new Error(`HTML получить не удалось. Для GitHub Pages настройте внешний proxy в config.js или используйте локальный запуск через node server.js. Последняя ошибка: ${lastError || 'нет ответа'}`);
  }

  return {
    html: loadedDocuments.join('\n'),
    loaderName: `proxy, проверено страниц: ${loadedDocuments.length}`
  };
}


function getAvailableProxyLoaders() {
  const localHosts = ['localhost', '127.0.0.1', '[::1]'];
  const canUseLocalProxy = window.location.protocol.startsWith('http') && localHosts.includes(window.location.hostname);
  const hasExternalProxy = Boolean(EXTERNAL_PROXY_ENDPOINT);

  if (!canUseLocalProxy && !hasExternalProxy) {
    addLog('WARN', 'Для GitHub Pages нужен внешний proxy endpoint. Без него останутся только нестабильные публичные proxy.', 'warn');
  }

  return proxyLoaders.filter(loader => {
    if (loader.localOnly) return canUseLocalProxy;
    if (loader.externalOnly) return hasExternalProxy;
    return true;
  });
}

function getEducationCandidateUrls(url) {
  const parsed = new URL(url);
  const origin = parsed.origin;
  const pathname = parsed.pathname.replace(/\/$/, '');
  const candidates = [parsed.href];

  const knownPaths = [
    '/sveden/',
    '/sveden',
    '/sveden/common/',
    '/sveden/common',
    '/sveden/document/',
    '/sveden/education/',
    '/sveden/employees/',
    '/sveden/objects/'
  ];

  knownPaths.forEach(path => candidates.push(`${origin}${path}`));

  if (pathname && pathname !== '') {
    candidates.push(`${origin}${pathname}/sveden/`);
  }

  return [...new Set(candidates)];
}

function hasEnoughOrder831Signals(html) {
  const normalized = normalizeText(html);
  const requiredHits = REQUIRED_SECTIONS_831.filter(rule => findMatch(rule, { raw: html, normalized }).status !== 'missing').length;
  return normalized.includes('сведения об образовательной организации') || normalized.includes('sveden') || requiredHits >= 6;
}

function extractBodyForMerge(html) {
  const value = String(html || '');
  const bodyMatch = value.match(/<body[^>]*>([\s\S]*?)<\/body>/i);
  const headMatch = value.match(/<head[^>]*>([\s\S]*?)<\/head>/i);
  return `${headMatch ? headMatch[1] : ''}${bodyMatch ? bodyMatch[1] : value}`;
}

function escapeAttribute(value) {
  return String(value || '').replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

async function fetchWithTimeout(url, timeout) {
  const controller = new AbortController();
  const timer = setTimeout(() => {
    controller.abort(`Таймаут ${Math.round(timeout / 1000)} сек.`);
  }, timeout);

  try {
    return await fetch(url, {
      signal: controller.signal,
      cache: 'no-store',
      headers: {
        Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8'
      }
    });
  } finally {
    clearTimeout(timer);
  }
}

function looksLikeHtml(value) {
  const html = String(value || '').trim().toLowerCase();
  return html.includes('<html') || html.includes('<!doctype') || html.includes('<head') || html.includes('<body');
}

function analyzeEducationalSite(url, html, loadTime, loaderName, selectedType) {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const parsedUrl = new URL(url);
  const links = Array.from(doc.querySelectorAll('a'));
  const headings = Array.from(doc.querySelectorAll('h1,h2,h3,h4'));
  const images = Array.from(doc.querySelectorAll('img'));
  const forms = Array.from(doc.querySelectorAll('form'));
  const textIndex = buildTextIndex(doc, links, headings);
  const organizationType = detectOrganizationType(textIndex, selectedType);
  const educationMatch = detectEducationSite(textIndex, organizationType);
  const specialSection = findMatch(sectionRule('Сведения об образовательной организации', ['сведения об образовательной организации', 'сведения об образовании', 'sveden', '/sveden', 'сведен'], ['сведения', 'образовательной', 'организации']), textIndex);
  const requiredResults = REQUIRED_SECTIONS_831.map(rule => ({ rule, match: findMatch(rule, textIndex) }));
  const optionalResults = OPTIONAL_SECTIONS.map(rule => ({ rule, match: findMatch(rule, textIndex) }));
  const fileResults = FILE_REQUIREMENTS.map(rule => ({ rule, match: findFileMatch(rule, links, textIndex) }));
  const accessibility = analyzeAccessibility(doc, links, images, forms);
  const navigation = analyzeNavigation(links, textIndex, specialSection);
  const order831Signals = (specialSection.status !== 'missing' ? 3 : 0) + requiredResults.filter(item => item.match.status !== 'missing').length;
  if (!educationMatch.isEducational && order831Signals >= 4) {
    educationMatch.isEducational = true;
    educationMatch.confidence = Math.max(educationMatch.confidence, 70);
    educationMatch.hits += order831Signals;
  }
  const issues = [];

  const requiredFound = requiredResults.filter(item => item.match.status === 'found').length;
  const requiredPartial = requiredResults.filter(item => item.match.status === 'partial').length;
  const fileFound = fileResults.filter(item => item.match.status === 'found').length;
  const filePartial = fileResults.filter(item => item.match.status === 'partial').length;
  const scoring = calculateComplianceScore({
    educationMatch,
    organizationType,
    specialSection,
    requiredResults,
    optionalResults,
    fileResults,
    accessibility,
    navigation
  });
  const score = scoring.score;
  const status = getComplianceStatus(score, educationMatch.isEducational, scoring.flags);

  addGeneralCards(issues, url, doc, loaderName, loadTime, educationMatch, organizationType, specialSection, navigation, scoring);
  addRequiredSectionCards(issues, requiredResults, organizationType);
  addOptionalSectionCards(issues, optionalResults, organizationType);
  addFileCards(issues, fileResults);
  addAccessibilityCards(issues, accessibility, navigation);
  addScoringCards(issues, scoring);
  addRecommendationsCards(issues, educationMatch, specialSection, requiredResults, fileResults, accessibility, organizationType, scoring);

  const priorityFixes = getPriorityFixes(issues);
  const summary = buildSummary(score, status, requiredFound, requiredPartial, fileFound, organizationType, educationMatch.isEducational, scoring);
  const categoryScores = scoring.categories;

  addLog('OK', `Обязательные подразделы: ${requiredFound} из ${REQUIRED_SECTIONS_831.length}.`, 'ok');
  addLog(accessibility.hasWeakVersion ? 'OK' : 'WARN', accessibility.hasWeakVersion ? 'Версия для слабовидящих найдена.' : 'Версия для слабовидящих не найдена.', accessibility.hasWeakVersion ? 'ok' : 'warn');
  addLog('OK', 'Отчёт по образовательной организации сформирован.', 'ok');

  return {
    id: createId(),
    url,
    createdAt: new Date().toISOString(),
    score,
    status,
    summary,
    categoryScores,
    organizationType,
    metrics: {
      url,
      title: getText(doc.querySelector('title')),
      loadTime,
      loaderName,
      requiredFound,
      requiredPartial,
      requiredTotal: REQUIRED_SECTIONS_831.length,
      fileFound,
      filePartial,
      fileTotal: FILE_REQUIREMENTS.length,
      linkCount: links.length,
      imageCount: images.length,
      hasSpecialSection: specialSection.status === 'found',
      hasWeakVersion: accessibility.hasWeakVersion,
      isEducational: educationMatch.isEducational,
      educationConfidence: educationMatch.confidence,
      navigationScore: navigation.score,
      legalPossiblePoints: scoring.possible,
      legalEarnedPoints: scoring.earned
    },
    checks: {
      required: serializeMatchResults(requiredResults),
      optional: serializeMatchResults(optionalResults),
      files: serializeMatchResults(fileResults),
      scoring: scoring.parts
    },
    issues,
    priorityFixes,
    loadError: ''
  };
}

function addGeneralCards(issues, url, doc, loaderName, loadTime, educationMatch, organizationType, specialSection, navigation, scoring) {
  issues.push(createIssue('stats', 'Общая информация о проверке', `Проверенный URL: ${url}. Тип организации: ${organizationType.label}. Загрузка: ${loaderName}.`, 'Оценка строится по требованиям Приказа № 831: специальный раздел, обязательные подразделы, доступность без регистрации, единая навигация, версия для слабовидящих и формат документов.', `Дата проверки: ${new Date().toLocaleString('ru-RU')}\nБаллы: ${scoring.earned} из ${scoring.possible}`, 'Статистика'));

  if (!educationMatch.isEducational) {
    issues.push(createIssue('critical', 'Сайт не похож на образовательную организацию', `Найдено признаков образовательного сайта: ${educationMatch.hits}.`, 'Проверьте, что введён сайт школы, колледжа, техникума или университета. Для других сайтов итоговая оценка автоматически считается несоответствием.', '', 'Средняя ОО'));
  } else {
    issues.push(createIssue('success', 'Сайт относится к образовательной тематике', `Найдено признаков образовательной организации: ${educationMatch.hits}.`, 'Можно продолжать проверку структуры, обязательных подразделов, доступности и файлов.', '', 'Средняя ОО'));
  }

  if (specialSection.status === 'found') {
    issues.push(createIssue('success', 'Специальный раздел найден', 'На сайте обнаружен раздел «Сведения об образовательной организации».', 'Раздел должен быть доступен с главной страницы и из основного меню без авторизации.', specialSection.sample, 'Приказ № 831'));
  } else if (specialSection.status === 'partial') {
    issues.push(createIssue('warning', 'Специальный раздел найден частично', 'Название раздела отличается от требуемого или найдено только косвенное совпадение.', 'Рекомендуется использовать точное название «Сведения об образовательной организации» и ссылку вида /sveden/.', specialSection.sample, 'Приказ № 831'));
  } else {
    issues.push(createIssue('critical', 'Нет раздела «Сведения об образовательной организации»', 'На главной странице не найден обязательный специальный раздел.', 'Добавьте заметную ссылку на раздел в основное меню и быстрый доступ на главной странице.', '<a href="/sveden">Сведения об образовательной организации</a>', 'Приказ № 831'));
  }

  if (navigation.hasCommonNavigation) {
    issues.push(createIssue('success', 'Единая навигация по специальному разделу найдена', 'На странице есть общий механизм навигации по сведениям об образовательной организации.', 'Сохраните единое меню на всех страницах специального раздела.', '', 'Структура'));
  } else {
    issues.push(createIssue('warning', 'Единая навигация по разделу выражена слабо', 'Найдено мало ссылок на обязательные подразделы, поэтому требования к общему механизму навигации подтверждены не полностью.', 'Сделайте единое меню «Сведения об образовательной организации» с переходами ко всем обязательным подразделам.', '', 'Структура'));
  }

  if (navigation.hasAuthBarrier) {
    issues.push(createIssue('critical', 'Есть признаки ограничения доступа', 'На странице найдены слова, связанные с авторизацией или закрытым доступом.', 'Проверьте, что раздел «Сведения об образовательной организации» и его подразделы доступны без регистрации и входа в личный кабинет.', navigation.authSample, 'Приказ № 831'));
  } else {
    issues.push(createIssue('success', 'Признаков обязательной регистрации не найдено', 'На проверенной странице не обнаружены явные признаки закрытого доступа к сведениям.', 'При ручной проверке убедитесь, что все подразделы открываются без авторизации.', '', 'Приказ № 831'));
  }

  issues.push(createIssue('stats', 'Техническая загрузка', `Примерное время получения HTML: ${loadTime.toFixed(2)} с.`, 'Если проверка через proxy нестабильна, можно повторить анализ или проверить сайт в браузере.', '', 'Статистика'));
}

function addRequiredSectionCards(issues, results, organizationType) {
  results.forEach(({ rule, match }) => {
    const title = rule.name;
    if (match.status === 'found') {
      issues.push(createIssue('success', title, 'Обязательный подраздел найден.', 'Название и ссылка соответствуют требованиям специального раздела.', match.sample, 'Приказ № 831'));
      return;
    }
    if (match.status === 'partial') {
      issues.push(createIssue('warning', title, 'Подраздел найден частично: название отличается или совпадает только по части ключевых слов.', 'Уточните название подраздела и сделайте его ближе к формулировке из Приказа № 831.', match.sample, 'Приказ № 831'));
      return;
    }
    issues.push(createIssue('critical', title, 'Обязательный подраздел не найден на проверенной странице.', 'Добавьте подраздел в раздел «Сведения об образовательной организации» и выведите ссылку в общем меню.', `<a href="/sveden/${slugify(rule.name)}">${rule.name}</a>`, organizationType.value === 'school' ? 'Средняя ОО' : 'Приказ № 831'));
  });
}

function addOptionalSectionCards(issues, results, organizationType) {
  results.forEach(({ rule, match }) => {
    const isSchoolFood = rule.name.includes('питания') && organizationType.value === 'school';
    const isConditional = rule.name.includes('стандарты') || rule.name.includes('Стипендии');
    const type = match.status === 'found' ? 'success' : isSchoolFood ? 'critical' : 'tips';
    const description = match.status === 'found'
      ? 'Условный или дополнительный раздел найден.'
      : isSchoolFood
        ? 'Для средней образовательной организации раздел питания должен быть доступен пользователям.'
        : isConditional
          ? 'Раздел относится к условным требованиям: его отсутствие не штрафуется автоматически, если оснований для размещения нет.'
          : 'Раздел не найден. Он может быть необязательным, но повышает полноту структуры образовательного сайта.';
    const fix = match.status === 'found'
      ? 'Сохраните раздел в навигации и поддерживайте актуальность информации.'
      : isSchoolFood
        ? 'Добавьте раздел «Организация питания в образовательной организации» и разместите его в меню специального раздела.'
        : 'Добавьте раздел, если требование применимо к вашей образовательной организации.';
    issues.push(createIssue(type, rule.name, description, fix, match.sample, isSchoolFood ? 'Средняя ОО' : 'Структура'));
  });
}

function addFileCards(issues, results) {
  results.forEach(({ rule, match }) => {
    if (match.status === 'found') {
      issues.push(createIssue('success', rule.name, 'Файл или страница с документом найдены.', 'Проверьте, что документ актуален, доступен без авторизации и открывается с мобильного устройства.', match.sample, 'Файлы'));
      return;
    }
    if (match.status === 'partial') {
      issues.push(createIssue('warning', rule.name, 'Найдена страница или упоминание, но явная ссылка на файл не обнаружена.', 'Добавьте PDF/DOCX-файл или отдельную страницу с понятным названием документа.', match.sample, 'Файлы'));
      return;
    }
    issues.push(createIssue('critical', rule.name, 'Обязательный документ или ссылка на него не найдены.', 'Добавьте документ в раздел «Документы» или соответствующий подраздел специального раздела.', '', 'Файлы'));
  });
}

function addAccessibilityCards(issues, accessibility) {
  if (accessibility.hasWeakVersion) {
    issues.push(createIssue('success', 'Версия для слабовидящих найдена', 'На сайте есть ссылка или элемент для перехода в режим для слабовидящих.', 'Сохраните ссылку в шапке сайта, чтобы она была доступна с любой страницы.', accessibility.weakSample, 'Доступность'));
  } else {
    issues.push(createIssue('critical', 'Версия для слабовидящих не найдена', 'На странице не найден текст «Версия для слабовидящих» или похожий элемент.', 'Добавьте заметную кнопку версии для слабовидящих в шапку сайта.', '<a href="/special">Версия для слабовидящих</a>', 'Доступность'));
  }

  if (accessibility.hasLang) {
    issues.push(createIssue('success', 'Атрибут lang найден', 'У html задан язык страницы.', 'Это помогает браузерам, экранным дикторам и поисковым системам.', '', 'Доступность'));
  } else {
    issues.push(createIssue('warning', 'Не задан lang у html', 'Язык страницы не указан.', 'Добавьте lang="ru" в тег html.', '<html lang="ru">', 'Доступность'));
  }

  if (accessibility.imagesWithoutAlt > 0) {
    issues.push(createIssue('warning', 'Изображения без alt', `Найдено изображений без описания: ${accessibility.imagesWithoutAlt}.`, 'Добавьте alt к информационным изображениям, особенно к баннерам, кнопкам и схемам.', '<img src="..." alt="Описание изображения">', 'Доступность'));
  } else {
    issues.push(createIssue('success', 'Alt у изображений не нарушает проверку', 'Критичных изображений без alt не обнаружено.', 'Периодически проверяйте новые изображения и баннеры.', '', 'Доступность'));
  }

  if (accessibility.hasViewport) {
    issues.push(createIssue('success', 'Meta viewport найден', 'Сайт имеет базовый признак адаптивности.', 'Проверьте реальное отображение на мобильных устройствах от 375px.', '', 'Доступность'));
  } else {
    issues.push(createIssue('warning', 'Meta viewport не найден', 'Сайт может некорректно отображаться на телефонах.', 'Добавьте viewport в head.', '<meta name="viewport" content="width=device-width, initial-scale=1.0">', 'Доступность'));
  }
}


function addScoringCards(issues, scoring) {
  const rows = scoring.parts
    .map(part => `${part.name}: ${part.earned} / ${part.possible}`)
    .join('\n');
  issues.push(createIssue(
    'stats',
    'Логика оценивания по Приказу № 831',
    'Итоговый балл рассчитывается только по требованиям к официальному сайту образовательной организации, а не по обычному SEO-аудиту.',
    'Основные критерии: образовательная принадлежность, специальный раздел, обязательные подразделы, единая навигация, отсутствие регистрации, версия для слабовидящих и документы в корректном формате.',
    rows,
    'Приказ № 831'
  ));
}

function addRecommendationsCards(issues, educationMatch, specialSection, requiredResults, fileResults, accessibility, organizationType, scoring) {
  const missingRequired = requiredResults.filter(item => item.match.status === 'missing').map(item => item.rule.name).slice(0, 5);
  const partialRequired = requiredResults.filter(item => item.match.status === 'partial').map(item => item.rule.name).slice(0, 3);
  const missingFiles = fileResults.filter(item => item.match.status === 'missing').map(item => item.rule.name).slice(0, 5);

  if (!educationMatch.isEducational) {
    issues.push(createIssue('tips', 'AI-рекомендация: проверить назначение сайта', 'Сайт не содержит достаточных признаков образовательной организации.', 'Для проверки по этому ТЗ используйте официальный сайт школы, колледжа или университета. На главной странице должны быть сведения об организации, расписание, документы и контакты.', '', 'AI-советы'));
    return;
  }

  if (specialSection.status !== 'found') {
    issues.push(createIssue('tips', 'AI-рекомендация: вынести сведения в отдельный раздел', 'Самая важная доработка — сделать отдельный официальный раздел с правильным названием.', 'Добавьте в главное меню пункт «Сведения об образовательной организации» и разместите внутри обязательные подразделы. Это повысит соответствие требованиям и упростит навигацию для родителей, студентов и проверяющих.', '', 'AI-советы'));
  }

  if (missingRequired.length) {
    issues.push(createIssue('tips', 'AI-рекомендация: закрыть обязательные подразделы', `Не найдены подразделы: ${missingRequired.join(', ')}.`, 'Добавьте отсутствующие подразделы в единую навигацию специального раздела. Названия лучше делать максимально близкими к формулировкам Приказа № 831.', '', 'AI-советы'));
  }

  if (scoring && !scoring.flags.navigationCompliant) {
    issues.push(createIssue('tips', 'AI-рекомендация: усилить доступность раздела для проверки', 'Навигация или доступ без регистрации подтверждены не полностью.', 'Сделайте ссылку на раздел «Сведения об образовательной организации» на главной странице, в основном меню и в общем меню всех страниц раздела. Подразделы должны открываться без входа в личный кабинет.', '', 'AI-советы'));
  }

  if (partialRequired.length) {
    issues.push(createIssue('tips', 'AI-рекомендация: унифицировать названия', `Частично совпали разделы: ${partialRequired.join(', ')}.`, 'Оставьте понятные пользовательские названия, но добавьте официальную формулировку в заголовок или подпись раздела.', '', 'AI-советы'));
  }

  if (missingFiles.length) {
    issues.push(createIssue('tips', 'AI-рекомендация: добавить документы и файлы', `Не хватает документов: ${missingFiles.join(', ')}.`, 'Разместите файлы в PDF/DOCX, добавьте дату обновления и сгруппируйте их внутри раздела «Документы».', '', 'AI-советы'));
  }

  if (!accessibility.hasWeakVersion) {
    issues.push(createIssue('tips', 'AI-рекомендация: улучшить доступность', 'На сайте не найдена версия для слабовидящих.', 'Добавьте заметную кнопку в шапку и проверьте контраст, масштабирование текста, alt у изображений и доступность форм.', '', 'AI-советы'));
  }

  if (organizationType.value === 'school') {
    issues.push(createIssue('tips', 'AI-рекомендация для средней образовательной организации', 'Для школы особенно важны питание, безопасность, расписание, раздел для родителей и доступная среда.', 'Добавьте отдельные блоки: «Организация питания», «Безопасность», «Родителям», «Расписание», «Вакантные места», «Версия для слабовидящих».', '', 'Средняя ОО'));
  }
}

function buildTextIndex(doc, links, headings) {
  const parts = [];
  parts.push(getText(doc.querySelector('title')));
  parts.push(getMetaContent(doc, 'description'));
  parts.push(getMetaContent(doc, 'keywords'));
  parts.push(doc.body ? doc.body.textContent : '');

  links.forEach(link => {
    parts.push(link.textContent || '');
    parts.push(link.getAttribute('href') || '');
    parts.push(link.getAttribute('title') || '');
    parts.push(link.getAttribute('aria-label') || '');
  });
  headings.forEach(heading => parts.push(heading.textContent || ''));
  doc.querySelectorAll('[itemprop],[id],[class],[content]').forEach(element => {
    parts.push(element.getAttribute('itemprop') || '');
    parts.push(element.getAttribute('id') || '');
    parts.push(element.getAttribute('class') || '');
    parts.push(element.getAttribute('content') || '');
  });

  const raw = parts.join(' ');
  return {
    raw,
    normalized: normalizeText(raw)
  };
}

function detectEducationSite(textIndex, organizationType) {
  const hits = EDUCATION_KEYWORDS.filter(keyword => textIndex.normalized.includes(normalizeText(keyword))).length;
  const typeBonus = organizationType.value !== 'auto' ? 2 : 0;
  const confidence = Math.min(100, Math.round(((hits + typeBonus) / 8) * 100));
  return {
    hits,
    confidence,
    isEducational: hits >= 2 || organizationType.value !== 'auto'
  };
}

function detectOrganizationType(textIndex, selectedType) {
  if (selectedType && selectedType !== 'auto') {
    return getOrganizationTypeMeta(selectedType);
  }

  const value = textIndex.normalized;
  if (value.includes('университет') || value.includes('институт') || value.includes('академия')) return getOrganizationTypeMeta('university');
  if (value.includes('колледж') || value.includes('техникум') || value.includes('спо')) return getOrganizationTypeMeta('college');
  if (value.includes('школа') || value.includes('лицей') || value.includes('гимназия') || value.includes('средняя общеобразовательная')) return getOrganizationTypeMeta('school');
  return getOrganizationTypeMeta('auto');
}

function getOrganizationTypeMeta(value) {
  const map = {
    auto: { value: 'auto', label: 'автоопределение' },
    school: { value: 'school', label: 'средняя образовательная организация' },
    college: { value: 'college', label: 'колледж / СПО' },
    university: { value: 'university', label: 'университет / вуз' }
  };
  return map[value] || map.auto;
}

function findMatch(rule, textIndex) {
  const normalized = textIndex.normalized;

  for (const alias of rule.aliases) {
    const needle = normalizeText(alias);
    const index = normalized.indexOf(needle);
    if (index !== -1) {
      return { status: 'found', score: 1, sample: getSample(textIndex.raw, alias) || alias };
    }
  }

  const hits = rule.tokens.filter(token => normalized.includes(normalizeText(token))).length;
  const ratio = rule.tokens.length ? hits / rule.tokens.length : 0;

  if (ratio >= 0.66) {
    return { status: 'partial', score: 0.5, sample: `Найдены ключевые слова: ${rule.tokens.filter(token => normalized.includes(normalizeText(token))).join(', ')}` };
  }

  return { status: 'missing', score: 0, sample: '' };
}

function findFileMatch(rule, links, textIndex) {
  const fileLinks = links.filter(link => isFileLink(link.getAttribute('href')));
  const matchingFile = fileLinks.find(link => {
    const linkText = normalizeText(`${link.textContent || ''} ${link.getAttribute('href') || ''} ${link.getAttribute('title') || ''}`);
    return rule.keywords.some(keyword => linkText.includes(normalizeText(keyword)));
  });

  if (matchingFile) {
    return { status: 'found', score: 1, sample: getCleanLinkSample(matchingFile) };
  }

  const anyMention = rule.keywords.find(keyword => textIndex.normalized.includes(normalizeText(keyword)));
  if (anyMention) {
    return { status: 'partial', score: 0.5, sample: `Найдено упоминание: ${anyMention}` };
  }

  return { status: 'missing', score: 0, sample: '' };
}

function analyzeAccessibility(doc, links, images, forms) {
  const rawLinks = links.map(link => `${link.textContent || ''} ${link.getAttribute('href') || ''} ${link.getAttribute('title') || ''} ${link.getAttribute('aria-label') || ''}`).join(' ');
  const normalizedLinks = normalizeText(rawLinks);
  const hasWeakVersion = normalizedLinks.includes('версия для слабовидящих') || normalizedLinks.includes('слабовидящих') || normalizedLinks.includes('special') || normalizedLinks.includes('eye') || normalizedLinks.includes('visibility');
  const weakSample = hasWeakVersion ? getSample(rawLinks, 'Версия для слабовидящих') || 'Найден признак версии для слабовидящих' : '';
  const hasLang = Boolean(doc.documentElement.getAttribute('lang'));
  const hasViewport = Boolean(doc.querySelector('meta[name="viewport"]'));
  const imagesWithoutAlt = images.filter(img => !img.hasAttribute('alt') || !String(img.getAttribute('alt') || '').trim()).length;
  const formsWithoutLabels = forms.filter(form => !form.querySelector('label') && !form.getAttribute('aria-label')).length;
  let score = 100;
  if (!hasWeakVersion) score -= 35;
  if (!hasLang) score -= 15;
  if (!hasViewport) score -= 20;
  if (imagesWithoutAlt > 0) score -= Math.min(20, imagesWithoutAlt * 4);
  if (formsWithoutLabels > 0) score -= 10;
  return { hasWeakVersion, weakSample, hasLang, hasViewport, imagesWithoutAlt, formsWithoutLabels, score: Math.max(0, score) };
}

function analyzeNavigation(links, textIndex, specialSection) {
  const linkCount = links.length;
  const educationLinks = REQUIRED_SECTIONS_831.filter(rule => findMatch(rule, textIndex).status !== 'missing').length;
  const specialLinks = links.filter(link => {
    const value = normalizeText(`${link.textContent || ''} ${link.getAttribute('href') || ''} ${link.getAttribute('title') || ''} ${link.getAttribute('aria-label') || ''}`);
    return value.includes('сведения об образовательной организации') || value.includes('/sveden') || value.includes('sveden');
  });
  const hasSpecialInNavigation = specialLinks.length > 0 || specialSection.status !== 'missing';
  const requiredMenuLinks = REQUIRED_SECTIONS_831.filter(rule => {
    return links.some(link => {
      const value = normalizeText(`${link.textContent || ''} ${link.getAttribute('href') || ''} ${link.getAttribute('title') || ''}`);
      return rule.aliases.some(alias => value.includes(normalizeText(alias))) || rule.tokens.every(token => value.includes(normalizeText(token)));
    });
  }).length;
  const hasCommonNavigation = hasSpecialInNavigation && requiredMenuLinks >= 7;
  const raw = textIndex.normalized;
  const authKeyword = AUTH_BARRIER_KEYWORDS.find(keyword => raw.includes(normalizeText(keyword)));
  const hasAuthBarrier = Boolean(authKeyword);
  const authSample = authKeyword ? `Найдено упоминание: ${authKeyword}` : '';
  const score = Math.min(100, Math.round((requiredMenuLinks / REQUIRED_SECTIONS_831.length) * 100));
  return { linkCount, educationLinks, requiredMenuLinks, hasCommonNavigation, score, hasSpecialInNavigation, hasAuthBarrier, authSample };
}

function calculateComplianceScore(data) {
  const parts = [];
  const addPart = (name, earned, possible) => {
    const safeEarned = Math.max(0, Math.min(possible, Number(earned) || 0));
    parts.push({ name, earned: roundScore(safeEarned), possible });
  };

  if (!data.educationMatch.isEducational) {
    addPart('Идентификация образовательной организации', 0, SCORE_WEIGHTS_831.education);
    return buildScoringResult(parts, {
      fullCompliance: false,
      navigationCompliant: false,
      documentFormatCompliant: false,
      mandatoryCompliant: false
    });
  }

  const specialEarned = data.specialSection.status === 'found'
    ? SCORE_WEIGHTS_831.specialSection
    : data.specialSection.status === 'partial'
      ? SCORE_WEIGHTS_831.specialSection * 0.5
      : 0;

  const requiredEarned = data.requiredResults.reduce((sum, item) => {
    if (item.match.status === 'found') return sum + 1;
    if (item.match.status === 'partial') return sum + 0.5;
    return sum;
  }, 0) / REQUIRED_SECTIONS_831.length * SCORE_WEIGHTS_831.requiredSubsections;

  const food = data.optionalResults.find(item => item.rule.name.includes('питания'));
  const schoolFoodApplies = data.organizationType.value === 'school';
  const schoolFoodEarned = !schoolFoodApplies
    ? 0
    : food && food.match.status === 'found'
      ? SCORE_WEIGHTS_831.schoolFood
      : food && food.match.status === 'partial'
        ? SCORE_WEIGHTS_831.schoolFood * 0.5
        : 0;

  const navigationEarned = calculateNavigationAccessPoints(data.navigation);
  const weakVersionEarned = data.accessibility.hasWeakVersion ? SCORE_WEIGHTS_831.weakVersion : 0;
  const documentEarned = data.fileResults.reduce((sum, item) => {
    if (item.match.status === 'found') return sum + 1;
    if (item.match.status === 'partial') return sum + 0.5;
    return sum;
  }, 0) / FILE_REQUIREMENTS.length * SCORE_WEIGHTS_831.documentFormat;

  addPart('Идентификация образовательной организации', SCORE_WEIGHTS_831.education, SCORE_WEIGHTS_831.education);
  addPart('Специальный раздел «Сведения об образовательной организации»', specialEarned, SCORE_WEIGHTS_831.specialSection);
  addPart('11 обязательных подразделов специального раздела', requiredEarned, SCORE_WEIGHTS_831.requiredSubsections);
  if (schoolFoodApplies) addPart('Раздел «Организация питания» для средней ОО', schoolFoodEarned, SCORE_WEIGHTS_831.schoolFood);
  addPart('Общая навигация, доступ с главной страницы и без регистрации', navigationEarned, SCORE_WEIGHTS_831.navigationAccess);
  addPart('Версия для слабовидящих', weakVersionEarned, SCORE_WEIGHTS_831.weakVersion);
  addPart('Документы и файлы в структуре раздела', documentEarned, SCORE_WEIGHTS_831.documentFormat);

  const mandatoryCompliant = data.specialSection.status === 'found'
    && data.requiredResults.every(item => item.match.status === 'found')
    && (!schoolFoodApplies || (food && food.match.status === 'found'));
  const navigationCompliant = data.navigation.hasCommonNavigation && data.navigation.hasSpecialInNavigation && !data.navigation.hasAuthBarrier;
  const documentFormatCompliant = documentEarned >= SCORE_WEIGHTS_831.documentFormat * 0.7;
  const fullCompliance = mandatoryCompliant && navigationCompliant && data.accessibility.hasWeakVersion && documentFormatCompliant;

  return buildScoringResult(parts, { fullCompliance, navigationCompliant, documentFormatCompliant, mandatoryCompliant });
}

function calculateNavigationAccessPoints(navigation) {
  let points = 0;
  if (navigation.hasSpecialInNavigation) points += 5;
  if (navigation.hasCommonNavigation) points += 5;
  if (!navigation.hasAuthBarrier) points += 5;
  return points;
}

function buildScoringResult(parts, flags) {
  const earned = roundScore(parts.reduce((sum, part) => sum + part.earned, 0));
  const possible = roundScore(parts.reduce((sum, part) => sum + part.possible, 0));
  const score = possible ? Math.round((earned / possible) * 100) : 0;
  return {
    score: Math.max(0, Math.min(100, score)),
    earned,
    possible,
    parts,
    flags,
    categories: Object.fromEntries(parts.map(part => [part.name, Math.round((part.earned / part.possible) * 100)]))
  };
}

function getComplianceStatus(score, isEducational, flags = {}) {
  if (!isEducational) return { code: 'fail', label: '❌ Не образовательный сайт' };
  if (flags.fullCompliance && score >= 90) return { code: 'conform', label: '✅ Соответствует' };
  if (score >= 60) return { code: 'partial', label: '⚠️ Частично соответствует' };
  return { code: 'fail', label: '❌ Не соответствует' };
}

function buildSummary(score, status, requiredFound, requiredPartial, fileFound, organizationType, isEducational, scoring) {
  if (!isEducational) {
    return 'Сайт не содержит достаточных признаков образовательной организации. Инструмент предназначен для школ, колледжей, техникумов и университетов.';
  }
  return `${status.label}. Оценка рассчитана по требованиям Приказа № 831: найдено обязательных подразделов ${requiredFound} из ${REQUIRED_SECTIONS_831.length}, частично: ${requiredPartial}; файловых требований: ${fileFound} из ${FILE_REQUIREMENTS.length}; баллы: ${scoring.earned} из ${scoring.possible}. Тип: ${organizationType.label}. Итог: ${score}/100.`;
}

function roundScore(value) {
  return Math.round(value * 10) / 10;
}

function buildFallbackReport(url, loadTime, errorMessage) {
  const issues = [
    createIssue('critical', 'Сайт не удалось загрузить', errorMessage || 'Не удалось получить HTML через доступные proxy-сервисы.', 'Проверьте URL, HTTPS, доступность главной страницы и отсутствие блокировок. Для точной проверки нужен публичный HTML.', '', 'Статистика'),
    createIssue('tips', 'AI-рекомендация', 'Проверка структуры невозможна без HTML-кода страницы.', 'Откройте сайт в браузере и убедитесь, что раздел «Сведения об образовательной организации» доступен без авторизации.', '', 'AI-советы')
  ];
  return {
    id: createId(),
    url,
    createdAt: new Date().toISOString(),
    score: 0,
    status: { code: 'fail', label: '❌ Не соответствует' },
    summary: 'HTML сайта не получен, поэтому соответствие требованиям не подтверждено.',
    categoryScores: { 'Приказ № 831': 0, 'Файлы': 0, 'Доступность': 0, 'Идентификация ОО': 0 },
    organizationType: getOrganizationTypeMeta(elements.orgTypeSelect.value),
    metrics: { url, loadTime, loaderName: 'нет данных', requiredFound: 0, requiredTotal: REQUIRED_SECTIONS_831.length, fileFound: 0, fileTotal: FILE_REQUIREMENTS.length, isEducational: false, hasWeakVersion: false },
    checks: { required: [], optional: [], files: [] },
    issues,
    priorityFixes: getPriorityFixes(issues),
    loadError: errorMessage || ''
  };
}

function finalizeReport(report) {
  state.currentReport = report;
  state.activeFilter = 'all';
  state.sectionFilter = null;
  setActiveTab('all');
  updateSummary(report);
  renderCards();
  saveHistory(report);
  localStorage.setItem(STORAGE_KEYS.lastReport, JSON.stringify(report));
  showToast('Отчёт по образовательной организации сформирован');
}

function updateSummary(report) {
  elements.scoreRing.style.setProperty('--score', report.score);
  elements.scoreValue.textContent = String(report.score);
  elements.scoreTitle.textContent = report.status.label;
  elements.scoreSummary.textContent = report.summary;

  clearNode(elements.priorityList);
  if (!report.priorityFixes.length) {
    const li = document.createElement('li');
    li.textContent = 'Критичных исправлений не найдено. Поддерживайте актуальность документов и разделов.';
    elements.priorityList.append(li);
    return;
  }

  report.priorityFixes.slice(0, 6).forEach(text => {
    const li = document.createElement('li');
    li.textContent = text;
    elements.priorityList.append(li);
  });
}

function renderCards() {
  clearNode(elements.cardsGrid);

  if (!state.currentReport) {
    const empty = document.createElement('article');
    empty.className = 'empty-state';
    const icon = document.createElement('span');
    icon.className = 'material-symbols-rounded';
    icon.textContent = 'analytics';
    const title = document.createElement('h2');
    title.textContent = 'Отчёт появится после анализа';
    const text = document.createElement('p');
    text.textContent = 'Сервис покажет соответствие образовательного сайта требованиям Приказа № 831.';
    empty.append(icon, title, text);
    elements.cardsGrid.append(empty);
    return;
  }

  const filtered = state.currentReport.issues.filter(issue => {
    const byType = state.activeFilter === 'all' || issue.type === state.activeFilter;
    const bySection = !state.sectionFilter || state.sectionFilter.includes(issue.section);
    return byType && bySection;
  });

  if (!filtered.length) {
    const empty = document.createElement('article');
    empty.className = 'empty-state';
    const icon = document.createElement('span');
    icon.className = 'material-symbols-rounded';
    icon.textContent = 'search_off';
    const title = document.createElement('h2');
    title.textContent = 'В этом разделе карточек нет';
    const text = document.createElement('p');
    text.textContent = 'Выберите другой фильтр или запустите анализ сайта.';
    empty.append(icon, title, text);
    elements.cardsGrid.append(empty);
    return;
  }

  filtered.forEach((issue, index) => {
    const card = createReportCard(issue);
    card.style.animationDelay = `${Math.min(index * 0.035, 0.35)}s`;
    elements.cardsGrid.append(card);
  });
}

function createReportCard(issue) {
  const meta = categoryMeta[issue.type] || categoryMeta.stats;
  const card = document.createElement('article');
  card.className = 'report-card';
  card.dataset.type = issue.type;

  const head = document.createElement('div');
  head.className = 'card-head';

  const icon = document.createElement('span');
  icon.className = 'card-icon material-symbols-rounded';
  icon.textContent = meta.icon;

  const titleWrap = document.createElement('div');
  titleWrap.className = 'card-title';
  const label = document.createElement('span');
  label.textContent = `${meta.label} · ${issue.section}`;
  const title = document.createElement('h3');
  title.textContent = issue.title;
  titleWrap.append(label, title);
  head.append(icon, titleWrap);

  const description = document.createElement('p');
  description.className = 'card-description';
  description.textContent = issue.description;

  const details = document.createElement('div');
  details.className = 'card-details';
  const fix = document.createElement('p');
  fix.textContent = `Рекомендация: ${issue.fix || 'Проверьте раздел вручную и обновите информацию.'}`;
  details.append(fix);

  if (issue.code) {
    const code = document.createElement('pre');
    code.className = 'code-sample';
    code.textContent = issue.code;
    details.append(code);
  }

  const actions = document.createElement('div');
  actions.className = 'card-actions';
  const more = document.createElement('button');
  more.className = 'card-button';
  more.type = 'button';
  more.textContent = 'Подробнее';
  more.addEventListener('click', () => {
    document.querySelectorAll('.report-card.is-open').forEach(openCard => {
      if (openCard !== card) openCard.classList.remove('is-open');
    });
    card.classList.toggle('is-open');
    more.textContent = card.classList.contains('is-open') ? 'Свернуть' : 'Подробнее';
  });

  const copy = document.createElement('button');
  copy.className = 'card-button';
  copy.type = 'button';
  copy.textContent = 'Скопировать';
  copy.addEventListener('click', () => copyText(`${issue.title}\n${issue.description}\n${issue.fix || ''}`));

  actions.append(more, copy);
  card.append(head, description, details, actions);
  return card;
}

function createIssue(type, title, description, fix, code, section) {
  return { type, title, description, fix, code, section };
}

function getPriorityFixes(issues) {
  return issues
    .filter(issue => issue.type === 'critical' || issue.type === 'warning')
    .map(issue => issue.title)
    .filter((item, index, arr) => arr.indexOf(item) === index)
    .slice(0, 8);
}

function loadDemoReport() {
  elements.urlInput.value = 'https://tspk.org/';
  elements.orgTypeSelect.value = 'college';
  handleAnalyze('https://tspk.org/');
}

function saveHistory(report) {
  state.history = state.history.filter(item => item.id !== report.id && item.url !== report.url);
  state.history.unshift({
    id: report.id,
    url: report.url,
    createdAt: report.createdAt,
    score: report.score,
    status: report.status,
    organizationType: report.organizationType,
    requiredFound: report.metrics.requiredFound,
    requiredTotal: report.metrics.requiredTotal,
    report
  });
  state.history = state.history.slice(0, 12);
  localStorage.setItem(STORAGE_KEYS.history, JSON.stringify(state.history));
  renderHistory();
}

function loadHistory() {
  try {
    state.history = JSON.parse(localStorage.getItem(STORAGE_KEYS.history) || '[]');
  } catch {
    state.history = [];
  }
}

function renderHistory() {
  clearNode(elements.historyList);
  const filtered = state.history.filter(item => state.historyFilter === 'all' || item.status.code === state.historyFilter);

  if (!filtered.length) {
    const empty = document.createElement('div');
    empty.className = 'history-empty';
    empty.textContent = state.history.length ? 'По выбранному статусу проверок нет.' : 'История пока пустая.';
    elements.historyList.append(empty);
    return;
  }

  filtered.forEach(item => {
    const card = document.createElement('article');
    card.className = 'history-item';

    const main = document.createElement('button');
    main.className = 'history-item-main';
    main.type = 'button';
    main.addEventListener('click', () => {
      state.currentReport = item.report;
      updateSummary(item.report);
      renderCards();
      scrollToSection('resultsWindow');
    });

    const title = document.createElement('strong');
    title.textContent = item.url;
    const date = document.createElement('small');
    date.textContent = formatDate(item.createdAt);
    main.append(title, date);

    const meta = document.createElement('div');
    meta.className = 'history-meta';
    const status = document.createElement('span');
    status.className = 'badge';
    status.textContent = item.status.label;
    const score = document.createElement('span');
    score.className = 'badge';
    score.textContent = `${item.score}/100`;
    const required = document.createElement('span');
    required.className = 'badge';
    required.textContent = `${item.requiredFound}/${item.requiredTotal}`;
    meta.append(status, score, required);

    const actions = document.createElement('div');
    actions.className = 'history-actions';
    const repeat = document.createElement('button');
    repeat.type = 'button';
    repeat.textContent = 'Повторить';
    repeat.addEventListener('click', () => handleAnalyze(item.url));
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.textContent = 'Удалить';
    remove.addEventListener('click', () => deleteHistoryItem(item.id));
    actions.append(repeat, remove);

    card.append(main, meta, actions);
    elements.historyList.append(card);
  });
}

function deleteHistoryItem(id) {
  state.history = state.history.filter(item => item.id !== id);
  localStorage.setItem(STORAGE_KEYS.history, JSON.stringify(state.history));
  renderHistory();
}

function clearHistory() {
  state.history = [];
  localStorage.removeItem(STORAGE_KEYS.history);
  renderHistory();
  showToast('История очищена');
}

function restoreLastReport() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEYS.lastReport) || 'null');
    if (!saved) return;
    state.currentReport = saved;
    updateSummary(saved);
    renderCards();
  } catch {
    localStorage.removeItem(STORAGE_KEYS.lastReport);
  }
}

function copyCurrentReport() {
  if (!state.currentReport) {
    showToast('Сначала сформируйте отчёт');
    return;
  }
  copyText(formatReportAsText(state.currentReport));
}

function exportCurrentReportJson() {
  if (!state.currentReport) {
    showToast('Сначала сформируйте отчёт');
    return;
  }
  const json = JSON.stringify(state.currentReport, null, 2);
  const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = `edu-inspector-report-${Date.now()}.json`;
  document.body.append(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(link.href);
  showToast('JSON-отчёт сохранён');
}

function formatReportAsText(report) {
  const lines = [];
  lines.push('ИНСПЕКТОР САЙТА ОО');
  lines.push(`URL: ${report.url}`);
  lines.push(`Дата: ${formatDate(report.createdAt)}`);
  lines.push(`Статус: ${report.status.label}`);
  lines.push(`Оценка: ${report.score}/100`);
  lines.push(`Тип: ${report.organizationType.label}`);
  lines.push('');
  lines.push(report.summary);
  lines.push('');
  lines.push('Обязательные подразделы:');
  report.checks.required.forEach(item => lines.push(`- ${item.name}: ${statusToText(item.status)}`));
  lines.push('');
  lines.push('Файлы и документы:');
  report.checks.files.forEach(item => lines.push(`- ${item.name}: ${statusToText(item.status)}`));
  lines.push('');
  lines.push('Рекомендации:');
  report.priorityFixes.forEach((fix, index) => lines.push(`${index + 1}. ${fix}`));
  return lines.join('\n');
}

function copyText(text) {
  navigator.clipboard.writeText(text)
    .then(() => showToast('Скопировано'))
    .catch(() => showToast('Не удалось скопировать'));
}

function sectionRule(name, aliases, tokens) {
  return { name, aliases, tokens };
}

function fileRule(name, keywords) {
  return { name, keywords };
}

function serializeMatchResults(results) {
  return results.map(({ rule, match }) => ({ name: rule.name, status: match.status, sample: match.sample }));
}

function statusToText(status) {
  if (status === 'found') return 'найдено';
  if (status === 'partial') return 'частично';
  return 'не найдено';
}

function getText(node) {
  return node ? String(node.textContent || '').trim() : '';
}

function getMetaContent(doc, name) {
  const node = doc.querySelector(`meta[name="${name}"]`);
  return node ? String(node.getAttribute('content') || '').trim() : '';
}

function isFileLink(href) {
  return /\.(pdf|doc|docx|xls|xlsx|ppt|pptx|odt|ods)(\?|#|$)/i.test(String(href || ''));
}

function getCleanLinkSample(link) {
  const text = String(link.textContent || '').replace(/\s+/g, ' ').trim();
  const href = String(link.getAttribute('href') || '').trim();
  if (text && href) return `${text} — ${href}`;
  return text || href;
}

function normalizeText(value) {
  return String(value || '')
    .toLowerCase()
    .replace(/ё/g, 'е')
    .replace(/[^a-zа-я0-9]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function getSample(raw, needle) {
  const source = String(raw || '').replace(/\s+/g, ' ').trim();
  const lower = source.toLowerCase();
  const index = lower.indexOf(String(needle || '').toLowerCase());
  if (index === -1) return '';
  const start = Math.max(0, index - 40);
  const end = Math.min(source.length, index + String(needle).length + 80);
  return source.slice(start, end).trim();
}

function slugify(value) {
  return normalizeText(value).replace(/\s+/g, '-').slice(0, 60);
}

function createId() {
  return `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function formatDate(value) {
  return new Date(value).toLocaleString('ru-RU', { dateStyle: 'short', timeStyle: 'short' });
}

function setHint(message, isError) {
  elements.formHint.textContent = message;
  elements.formHint.classList.toggle('is-error', Boolean(isError));
}

function setPreview(url) {
  elements.sitePreview.src = url;
  elements.previewPlaceholder.classList.add('hidden');
}

function resetLog() {
  clearNode(elements.analysisLog);
}

function addLog(label, message, type = '') {
  const line = document.createElement('p');
  if (type) line.className = `log-${type}`;
  const tag = document.createElement('span');
  tag.textContent = `[${label}]`;
  line.append(tag, document.createTextNode(` ${message}`));
  elements.analysisLog.append(line);
  elements.analysisLog.scrollTop = elements.analysisLog.scrollHeight;
}

function setLoadingState(isLoading) {
  const button = elements.scanForm.querySelector('button[type="submit"]');
  button.disabled = isLoading;
  button.querySelector('.material-symbols-rounded').textContent = isLoading ? 'progress_activity' : 'play_arrow';
  button.lastChild.textContent = isLoading ? ' Анализируем' : ' Анализировать';
}

function setActiveTab(name) {
  elements.tabs.forEach(tab => tab.classList.toggle('active', tab.dataset.filter === name));
}

function setActiveNav(name) {
  elements.navPills.forEach(item => item.classList.toggle('active', item.dataset.nav === name));
}

function scrollToSection(id) {
  const target = document.getElementById(id);
  if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function loadTheme() {
  const savedTheme = localStorage.getItem(STORAGE_KEYS.theme) || 'light';
  applyTheme(savedTheme);
}

function toggleTheme() {
  const current = document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';
  applyTheme(current === 'dark' ? 'light' : 'dark');
}

function applyTheme(theme) {
  document.documentElement.dataset.theme = theme;
  elements.body.dataset.theme = theme;
  localStorage.setItem(STORAGE_KEYS.theme, theme);
  elements.themeLabel.textContent = theme === 'dark' ? 'Светлая' : 'Тёмная';
  elements.themeIcon.textContent = theme === 'dark' ? 'light_mode' : 'dark_mode';
}

function showToast(message) {
  elements.toast.textContent = message;
  elements.toast.classList.add('show');
  clearTimeout(showToast.timer);
  showToast.timer = setTimeout(() => elements.toast.classList.remove('show'), 2800);
}

function clearNode(node) {
  while (node.firstChild) node.removeChild(node.firstChild);
}
