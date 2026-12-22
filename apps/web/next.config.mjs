import createNextIntlPlugin from 'next-intl/plugin'
import withBundleAnalyzer from '@next/bundle-analyzer'
import withPWAInit from '@ducanh2912/next-pwa'
import { withSentryConfig } from '@sentry/nextjs/config'

// Плагин next-intl указывает на src/i18n/request.ts (i18n без locale-префикса в URL).
const withNextIntl = createNextIntlPlugin('./src/i18n/request.ts')

// PWA (задача 13.2): service worker в public/, офлайн-фолбэк, кэш расписания NetworkFirst.
// В dev отключён, чтобы не мешать HMR.
//
// На e2e-стенде (E2E=1, playwright.config.ts) — тоже. Стенд собирается прод-сборкой, а
// прод-сборка с PWA и кэширует страницы между тестами чужим service worker'ом, и пишет
// свежий sw.js прямо в public/ — то есть правит рабочее дерево во время прогона.
const withPWA = withPWAInit({
  dest: 'public',
  disable: process.env.NODE_ENV === 'development' || process.env.E2E === '1',
  register: true,
  cacheOnFrontEndNav: true,
  // Кастомный код SW (Web Push: push/notificationclick) — из apps/web/worker/, компилируется
  // next-pwa и подключается в sw.js (Ф13.3).
  customWorkerSrc: 'worker',
  fallbacks: { document: '/offline' },
  workboxOptions: {
    // Новый SW обязан ЖДАТЬ решения пользователя, а не подменять себя сам.
    //
    // Дефолт next-pwa — skipWaiting: true, и он противоречит остальному коду: SW
    // активировался бы сразу, clientsClaim перехватывал бы открытую страницу, а наш
    // обработчик controllerchange перезагружал бы её под руками — посреди набора
    // сообщения или заполнения формы. Именно от этого предостерегает комментарий в
    // use-sw-update.ts, но конфигурация делала ровно обратное.
    //
    // false — ждущий SW стоит и ничего не трогает, пока человек не нажмёт «Обновить»
    // (тост или кнопка в настройках). Тогда страница шлёт SKIP_WAITING (worker/index.ts),
    // SW активируется, controllerchange перезагружает — уже по согласию.
    skipWaiting: false,
    // Офлайн-кэш только для полезных сценариев чтения (docs/UNIFIED_UX.md PR-10/#16):
    // расписание, Student Pass, «Сегодня», недавние материалы/задания, часть истории
    // сообщений. Все — NetworkFirst и ТОЛЬКО GET → мутации (POST/PUT/PATCH/DELETE) не
    // перехватываются и выполняются только online.
    runtimeCaching: [
      {
        // Расписание — сначала сеть, при офлайне отдаём кэш (docs/IMPLEMENTATION_PLAN.md 13.2).
        urlPattern: /\/api\/v1\/schedule(\/|\?|$)/,
        handler: 'NetworkFirst',
        method: 'GET',
        options: {
          cacheName: 'schedule-api',
          networkTimeoutSeconds: 5,
          expiration: { maxEntries: 32, maxAgeSeconds: 24 * 60 * 60 },
        },
      },
      {
        // Цифровой студенческий (карта показывается офлайн; QR-токен обновится при сети).
        urlPattern: /\/api\/v1\/student-id\/me(\?|$)/,
        handler: 'NetworkFirst',
        method: 'GET',
        options: {
          cacheName: 'student-pass-api',
          networkTimeoutSeconds: 5,
          expiration: { maxEntries: 2, maxAgeSeconds: 24 * 60 * 60 },
        },
      },
      {
        // Операционный экран «Сегодня» (BFF) — последний известный день офлайн.
        urlPattern: /\/api\/v1\/me\/today(\?|$)/,
        handler: 'NetworkFirst',
        method: 'GET',
        options: {
          cacheName: 'me-today-api',
          networkTimeoutSeconds: 5,
          expiration: { maxEntries: 4, maxAgeSeconds: 6 * 60 * 60 },
        },
      },
      {
        // Недавно открытые материалы (список + метаданные).
        urlPattern: /\/api\/v1\/materials(\/|\?|$)/,
        handler: 'NetworkFirst',
        method: 'GET',
        options: {
          cacheName: 'materials-api',
          networkTimeoutSeconds: 5,
          expiration: { maxEntries: 48, maxAgeSeconds: 24 * 60 * 60 },
        },
      },
      {
        // Задания и своя сдача (черновик читается офлайн; отправка — только online).
        urlPattern: /\/api\/v1\/assignments(\/|\?|$)/,
        handler: 'NetworkFirst',
        method: 'GET',
        options: {
          cacheName: 'assignments-api',
          networkTimeoutSeconds: 5,
          expiration: { maxEntries: 48, maxAgeSeconds: 12 * 60 * 60 },
        },
      },
      {
        // Часть истории сообщений (последние открытые чаты).
        urlPattern: /\/api\/v1\/chats\/[^/]+\/messages(\?|$)/,
        handler: 'NetworkFirst',
        method: 'GET',
        options: {
          cacheName: 'chat-messages-api',
          networkTimeoutSeconds: 5,
          expiration: { maxEntries: 100, maxAgeSeconds: 24 * 60 * 60 },
        },
      },
    ],
  },
})

// Версия сборки. Railway отдаёт SHA коммита; локально берём метку времени, чтобы две
// сборки подряд всё-таки отличались. Значение видно в настройках и в консоли — без него
// невозможно ответить на вопрос «а обновилось ли вообще», а именно он и возникает, когда
// приложение с домашнего экрана неделями не перезапускают.
const buildId = (
  process.env.RAILWAY_GIT_COMMIT_SHA ||
  process.env.VERCEL_GIT_COMMIT_SHA ||
  process.env.GIT_COMMIT_SHA ||
  `dev-${Date.now().toString(36)}`
).slice(0, 12)

/**
 * Заголовки безопасности для всех страниц приложения.
 *
 * Helmet на API закрывает только ответы API — на страницы Next он не распространяется,
 * и до этого платформа отдавалась вообще без защитных заголовков: её можно было положить
 * в <iframe> на чужом домене (кликджекинг на подтверждении входа по QR и на любом
 * необратимом действии), а против XSS не было второго рубежа.
 *
 * Источники берём из тех же NEXT_PUBLIC_*, по которым приложение ходит в рантайме:
 * API, WebSocket и MinIO живут на отдельных origin'ах и в dev, и на Railway, поэтому
 * прибить их к 'self' нельзя — CSP молча оборвал бы загрузку данных и аватаров.
 */
function securityHeaders() {
  const isDev = process.env.NODE_ENV === 'development'

  /** origin из переменной окружения; пустая/битая — молча пропускаем. */
  const origin = (value) => {
    if (!value) return null
    try {
      return new URL(value).origin
    } catch {
      return null
    }
  }

  const api = origin(process.env.NEXT_PUBLIC_API_URL)
  const ws = origin(process.env.NEXT_PUBLIC_WS_URL)
  const minio = origin(process.env.NEXT_PUBLIC_MINIO_URL)
  // Ретранслятор камер (docs/PROJECT.md §3.10): плеер берёт с него LL-HLS. На проде он за
  // HTTPS и проходит по `https:` ниже; явный origin нужен стенду, где он на http.
  const mediaRelay = origin(process.env.NEXT_PUBLIC_MEDIA_RELAY_URL)
  const wsScheme = ws ? ws.replace(/^http/, 'ws') : null

  const uniq = (list) => [...new Set(list.filter(Boolean))].join(' ')

  const csp = [
    "default-src 'self'",
    // Next отдаёт инлайновый бутстрап без nonce, а dev-режим вдобавок требует eval.
    // Директива остаётся слабой осознанно: ужесточение требует nonce-пайплайна и
    // отдельной задачи. Ценность этого CSP — в директивах ниже, они работают уже сейчас.
    `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ''}`,
    "style-src 'self' 'unsafe-inline'",
    // `https:` в этих трёх директивах — намеренное послабление, а не недосмотр.
    // Картинки и загрузка идут по presigned-ссылкам, адрес которых выдаёт API из своего
    // MINIO_PUBLIC_ENDPOINT: разойдись он с NEXT_PUBLIC_MINIO_URL — и CSP молча погасил бы
    // все аватары и прямую загрузку файлов, а в консоли осталось бы одно «Refused to
    // connect». Цена послабления мала: script-src здесь всё равно с 'unsafe-inline', то
    // есть от XSS защищают не эти директивы, а object-src/base-uri/form-action ниже.
    // Явные origin'ы оставлены документацией: по ним видно, куда ходит приложение.
    uniq(['img-src', "'self'", 'data:', 'blob:', 'https:', minio, api]),
    uniq(['media-src', "'self'", 'blob:', 'https:', minio, api, mediaRelay]),
    // wss://127.0.0.1:13579 — NCALayer на компьютере пользователя: через него подписывают
    // ключом ЭЦП при входе и привязке (docs/PROJECT.md §8.3). Его и так покрывает `wss:`, но
    // origin вписан явно: сузят `wss:` до своих адресов — вход по ЭЦП не должен молча отвалиться.
    uniq([
      'connect-src',
      "'self'",
      'https:',
      'wss:',
      api,
      ws,
      wsScheme,
      minio,
      mediaRelay,
      'wss://127.0.0.1:13579',
    ]),
    "font-src 'self' data:",
    "worker-src 'self' blob:",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    // Главное здесь: приложение нельзя встроить во фрейм на чужом домене.
    "frame-ancestors 'none'",
  ].join('; ')

  return [
    { key: 'Content-Security-Policy', value: csp },
    // Дубль frame-ancestors для браузеров, которые его не поддерживают.
    { key: 'X-Frame-Options', value: 'DENY' },
    { key: 'X-Content-Type-Options', value: 'nosniff' },
    { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
    // Камера нужна сканеру QR (вход по QR, отметка посещаемости) — на своём origin.
    { key: 'Permissions-Policy', value: 'camera=(self), microphone=(self), geolocation=()' },
    // HSTS: браузер сам переписывает http:// на https:// и не даёт кликнуть «продолжить»
    // мимо предупреждения о сертификате. Заголовок есть в docker/prod/nginx/templates, но в
    // деплое на Railway nginx в цепочке нет — Next отдаёт страницы сам, и полагаться на
    // чужой edge в вопросе, уйдут ли auth-cookie по открытому каналу, не стоит.
    //
    // Только в проде: в dev платформа живёт на http://localhost, и HSTS приколотил бы
    // localhost к https для ВСЕХ проектов на машине (заголовок кэшируется браузером на
    // год и по домену, а не по порту). preload не добавляем — это билет в один конец.
    ...(isDev
      ? []
      : [
          {
            key: 'Strict-Transport-Security',
            value: 'max-age=31536000; includeSubDomains',
          },
        ]),
  ]
}

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // Тот же идентификатор, что показывается пользователю, становится и buildId Next:
  // ссылки на чанки меняются вместе с ним, значит меняется и precache-манифест SW.
  generateBuildId: () => buildId,
  env: { NEXT_PUBLIC_BUILD_ID: buildId },
  // Отдельная папка сборки для e2e-стенда (NEXT_DIST_DIR=.next-e2e): позволяет держать
  // прогон Playwright и обычный `pnpm dev` одновременно — иначе два процесса Next дерутся
  // за общий `.next`. В обычном режиме переменной нет и путь прежний.
  distDir: process.env.NEXT_DIST_DIR || '.next',
  // Повторный заход на страницу в течение 30 с берёт её из кэша маршрутизатора, а не
  // запрашивает заново. Страницы — тонкие обёртки над клиентскими экранами (данные у них в
  // React Query со своим кэшем), поэтому устаревать в RSC-ответе нечему; зато без кэша
  // (по умолчанию в Next 15 — 0 с) каждый возврат на экран мигал лоадером loading.tsx.
  // Смена пользователя кэш не переживает: выход — всегда полная перезагрузка /login.
  //
  // `dynamicOnHover` включает проп `unstable_dynamicOnHover` у Link (ссылки меню — NavLink):
  // без флага проп молча ничего не делает (process.env.__NEXT_DYNAMIC_ON_HOVER в
  // next/dist/client/components/links.js), и наведение не подгружало страницу.
  //
  // `optimizePackageImports` для Jafari Charts: пакет — бочка из семейств графиков
  // (линии и полосы, воронка, круговые…), и без оптимизации импорт одного полотна тянул бы
  // в чанк всю библиотеку. С ней в чанк попадает только семейство, из которого импортируют
  // (замер авторов библиотеки на Next 15: 41 КБ JS маршрута против 74 КБ).
  experimental: {
    staleTimes: { dynamic: 30 },
    dynamicOnHover: true,
    inlineCss: true,
    optimizePackageImports: ['@jafari/charts'],
  },
  // Линтинг — отдельным шагом (root ESLint / CI), не во время next build.
  eslint: { ignoreDuringBuilds: true },
  // Минимальный self-contained сервер для production-образа (docker/apps/web/Dockerfile).
  output: 'standalone',
  // Монорепо: трейсинг зависимостей от корня воркспейса.
  outputFileTracingRoot: new URL('../../', import.meta.url).pathname,
  // Единый origin: браузер ходит на /api/* СВОЕГО домена, web проксирует их на api.
  // Так auth-cookie (sh_refresh, sh_role) становятся first-party и видны middleware,
  // а CORS для HTTP не нужен. Цель читается на этапе build (Dockerfile ARG
  // API_PROXY_TARGET). Без неё (dev) rewrite не добавляется — ходим напрямую.
  // Сам файл service worker кешировать нельзя. Браузер сверяет его побайтово, и если
  // между ним и пользователем окажется прокси или CDN, отдающий вчерашнюю копию, новый
  // SW не будет обнаружен вообще — приложение останется на старой версии навсегда, и
  // никакая кнопка «обновить» не поможет: проверять будет нечего. Next по умолчанию
  // отдаёт файлы из public/ с max-age=0, но полагаться на умолчание здесь нельзя —
  // цена ошибки слишком велика, а заголовок бесплатный.
  async headers() {
    return [
      {
        source: '/:file(sw.js|sw.js.map|workbox-:hash*.js|worker-:hash*.js|fallback-:hash*.js)',
        headers: [
          { key: 'Cache-Control', value: 'no-cache, no-store, must-revalidate' },
          { key: 'Service-Worker-Allowed', value: '/' },
        ],
      },
      {
        // Манифест меняется редко, но устаревший ломает вид уже установленного ярлыка.
        source: '/manifest.webmanifest',
        headers: [{ key: 'Cache-Control', value: 'public, max-age=0, must-revalidate' }],
      },
      { source: '/:path*', headers: securityHeaders() },
    ]
  },

  async rewrites() {
    const target = process.env.API_PROXY_TARGET?.replace(/\/$/, '')
    if (!target) return []
    return [{ source: '/api/:path*', destination: `${target}/api/:path*` }]
  },
}

// Анализ состава бандла (Ф13.6): `ANALYZE=1 pnpm --filter web build` открывает отчёт
// в браузере и кладёт html рядом со сборкой. Без переменной обёртка — пустышка, поэтому
// на обычную сборку (и на прод) она не влияет вовсе. Размеры маршрутов next build печатает
// и так; анализатор отвечает на другой вопрос — ЧТО внутри общего чанка.
const withAnalyzer = withBundleAnalyzer({ enabled: process.env.ANALYZE === '1' })

// Sentry (Ф13.8) — самый внешний слой: ему нужен уже собранный webpack-конфиг, чтобы
// подложить плагин загрузки source maps. Без SENTRY_AUTH_TOKEN загрузка карт молча
// пропускается, сборка не падает — так собирается dev и CI без секретов.
export default withSentryConfig(withAnalyzer(withPWA(withNextIntl(nextConfig))), {
  org: process.env.SENTRY_ORG,
  project: process.env.SENTRY_PROJECT,
  authToken: process.env.SENTRY_AUTH_TOKEN,

  // Без source maps стектрейс минифицирован и бесполезен. Карты загружаются в Sentry
  // и удаляются из сборки, чтобы не отдавать исходники браузеру.
  sourcemaps: { deleteSourcemapFilesAfterUpload: true },

  // Прокси-роут на своём домене: мобильные блокировщики рекламы и корпоративные DNS
  // режут запросы к *.sentry.io, и ошибки с телефонов просто не доходили бы.
  tunnelRoute: '/monitoring',

  // Логи самого плагина в консоль сборки — только если что-то пошло не так.
  silent: !process.env.CI,

  webpack: {
    treeshake: {
      // Вырезать внутренние debug-логи SDK из бандла (меньше кода в браузере).
      removeDebugLogging: true,
      // Трейсинг производительности выключен (см. tracesSampleRate в shared/lib/
      // sentry-options.ts) — вырезаем и его код. Условие, а не жёсткое true: иначе
      // включение сэмплирования через env не заработало бы, а причину пришлось бы
      // искать долго. Sample rate тоже читается на сборке, так что решение согласовано.
      removeTracing: !Number(process.env.NEXT_PUBLIC_SENTRY_TRACES_SAMPLE_RATE),
    },
  },
})
