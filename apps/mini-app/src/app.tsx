import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { initTelegram, isTelegram, startParam, webApp } from './telegram/webapp'
import { onSessionLost, openSession, type MiniUser } from './api/client'
import { LinkScreen } from './screens/link'
import { ComplaintsScreen } from './screens/complaints'
import { ControlScreen } from './screens/control'
import { SupportScreen } from './screens/support'
import { PeopleScreen } from './screens/people'
import { OverviewScreen } from './screens/overview'
import { SettingsScreen } from './screens/settings'
import { useBackButton, useSettingsButton } from './telegram/use-telegram'
import { fetchBadges, type Badges } from './api/badges'
import { TabBar } from './ui/tab-bar'
import { SwipeTabs } from './ui/swipe-tabs'
import { Tabs } from './ui/tabs'
import { ScreenHeader } from './ui/screen-header'
import { StatePlate } from './ui/state-plate'
import { IconComplaints, IconControl, IconPeople, IconSupport } from './ui/icons'
import logoUrl from './assets/logo-on-dark.png'
import { t } from './i18n'
import { navigate } from './lib/navigate'
import { hideSplash } from './lib/splash'
import { goBack, useCanGoBack } from './lib/back'

// Мини-апп для администраторов и модераторов платформы.
//
// Единственный вход — подписанный initData от Telegram: при старте он меняется на короткий
// токен. Дальше возможны ровно три исхода, и каждому соответствует экран; четвёртый —
// сессия истекла позже, чем подпись Telegram можно предъявить снова (`expired`).
//
// Отказ сессии НЕ означает «не привязан»: сервер одинаково отвечает «нет доступа» и когда
// привязки нет, и когда роль больше не та — по разнице ответов вычислялось бы, кто из
// админов привязан (docs/PROJECT.md §Мини-апп). Клиент причину не знает и потому предлагает
// единственное действие, которое способно помочь: ввести код. Нет доступа в принципе —
// код не подойдёт, и об этом скажет уже сам ответ на привязку.

type Tab = 'complaints' | 'support' | 'people' | 'control'

// Вкладки мини-аппа. «Управление» — только администратору: рычаги платформы пишет он
// один, и показывать модератору вкладку, где сервер всё равно откажет, значило бы
// обещать несуществующее действие.
const TABS: {
  id: Tab
  labelKey: 'tabComplaints' | 'tabSupport' | 'tabPeople' | 'tabControl'
  icon: (filled: boolean) => ReactNode
  adminOnly?: boolean
}[] = [
  {
    id: 'complaints',
    labelKey: 'tabComplaints',
    icon: (filled) => <IconComplaints filled={filled} />,
  },
  { id: 'support', labelKey: 'tabSupport', icon: (filled) => <IconSupport filled={filled} /> },
  // Люди доступны и модератору: блокировка — его инструмент, а не только админский.
  { id: 'people', labelKey: 'tabPeople', icon: (filled) => <IconPeople filled={filled} /> },
  {
    id: 'control',
    labelKey: 'tabControl',
    icon: (filled) => <IconControl filled={filled} />,
    adminOnly: true,
  },
]

type State =
  | { status: 'starting' }
  | { status: 'outside' }
  | { status: 'link' }
  | { status: 'ready'; user: MiniUser }
  | { status: 'expired' }

export function App() {
  const [state, setState] = useState<State>({ status: 'starting' })
  // Ссылка из уведомления: `complaint_<id>` / `support_<id>`. Читается один раз при
  // старте — дальше человек ходит по вкладкам сам, и возвращать его к той же карточке
  // при каждом рендере было бы навязчиво.
  const [deepLink] = useState(() => startParam())
  const [tab, setTab] = useState<Tab>(deepLink?.kind === 'support' ? 'support' : 'complaints')

  useEffect(() => initTelegram(), [])

  // Стрелку возврата просим у клиента только тогда, когда есть куда возвращаться: пока
  // мы её не просим, Telegram держит в шапке своё «Закрыть», и это единственный выход из
  // мини-аппа. Показанная на верхнем экране стрелка закрыла бы его собой (lib/back.ts).
  useBackButton(useCanGoBack() ? goBack : null)

  const start = useCallback(async () => {
    if (!isTelegram()) {
      setState({ status: 'outside' })
      return
    }
    try {
      setState({ status: 'ready', user: await openSession() })
    } catch {
      setState({ status: 'link' })
    }
  }, [])

  useEffect(() => {
    void start()
  }, [start])

  // Токен истёк, а продлить его нечем: подпись Telegram старше пяти минут. Экран с
  // просьбой переоткрыть честнее, чем отказ каждого следующего действия.
  useEffect(() => {
    onSessionLost(() => setState({ status: 'expired' }))
    return () => onSessionLost(null)
  }, [])

  // Заставка держится ровно до того, как стало известно, что показывать. Снимать её по
  // расписанию, как на сайте, нельзя: за ней прячется обмен initData на токен, и ушедшее
  // раньше ответа полотно обнажило бы пустой экран.
  useEffect(() => {
    if (state.status !== 'starting') hideSplash()
  }, [state.status])

  return (
    <div className="app">
      <main className="content">
        {/* На старте не рисуется ничего: экран закрыт заставкой (lib/splash.ts), и любая
            надпись под ней — это текст, которого никто не увидит, но который успеет
            дёрнуть раскладку в момент, когда полотно уходит. */}
        {state.status === 'outside' && <Outside />}
        {state.status === 'link' && (
          <LinkScreen onLinked={(user) => setState({ status: 'ready', user })} />
        )}
        {state.status === 'ready' && (
          <ReadyView
            userId={state.user.id}
            role={state.user.role}
            tab={tab}
            onTab={setTab}
            deepLink={deepLink}
          />
        )}
        {state.status === 'expired' && (
          <div className="screen">
            <StatePlate title={t('sessionExpiredTitle')} text={t('sessionExpiredText')}>
              <button
                type="button"
                className="fallback-submit plate-action"
                onClick={() => webApp()?.close()}
              >
                {t('sessionExpiredClose')}
              </button>
            </StatePlate>
          </div>
        )}
      </main>
    </div>
  )
}

function ReadyView({
  userId,
  role,
  tab,
  onTab,
  deepLink,
}: {
  userId: string
  role: MiniUser['role']
  tab: Tab
  onTab: (tab: Tab) => void
  deepLink: { kind: 'complaint' | 'support'; id: string } | null
}) {
  const isAdmin = role === 'PLATFORM_ADMIN'
  const tabs = TABS.filter((item) => isAdmin || !item.adminOnly)
  // Модератор, стоящий на вкладке администратора, получил бы пустой экран: сводим к
  // первой доступной, а не рисуем заглушку «нет прав» там, где вкладки просто нет.
  const active = tabs.some((item) => item.id === tab) ? tab : 'complaints'
  const badges = useBadges()
  // Настройки открываются из меню «⋯» Telegram вместо вкладки: закрыл — и ты в той же
  // вкладке. Держать её смонтированной под настройками нельзя: её нативные кнопки
  // (MainButton ответа в поддержке) остались бы висеть под чужим экраном.
  const [settings, setSettings] = useState(false)
  useSettingsButton(settings ? null : () => navigate(() => setSettings(true)))

  // Смена раздела ставит новый экран в начало. Без этого вкладка открывалась там, где
  // была прокрутка предыдущей: пролистал очередь жалоб, ушёл в «Люди» — и попал в
  // середину пустого экрана, где на вид ничего нет. Мгновенно, а не плавно: плавная
  // прокрутка соревновалась бы с анимацией самого перехода.
  const selectTab = useCallback(
    (next: Tab) => {
      onTab(next)
      window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior })
    },
    [onTab],
  )

  if (settings) {
    return <SettingsScreen onBack={() => navigate(() => setSettings(false), 'back')} />
  }

  return (
    <>
      {/*
       * Разделы листаются и пальцем: соседние вкладки — это соседние страницы, и ходить
       * между ними смахиванием быстрее, чем тянуться к панели внизу. Список разделов
       * передаётся тот же, что и панели, — порядок жеста обязан совпадать с порядком
       * значков, иначе «вправо» уводит не туда, куда показывает панель.
       */}
      <SwipeTabs ids={tabs.map((item) => item.id)} active={active} onSelect={selectTab}>
        {active === 'complaints' && (
          <ComplaintsScreen initialId={deepLink?.kind === 'complaint' ? deepLink.id : undefined} />
        )}
        {active === 'support' && (
          <SupportScreen initialId={deepLink?.kind === 'support' ? deepLink.id : undefined} />
        )}
        {active === 'people' && <PeopleScreen viewerRole={role} />}
        {active === 'control' && <ControlTab userId={userId} />}
      </SwipeTabs>
      {/*
       * Панель вкладок идёт ПОСЛЕ содержимого и в разметке, и на экране: она висит внизу,
       * у большого пальца. Порядок в DOM совпадает с порядком на экране намеренно —
       * читалка обойдёт экран так же, как его видит человек, а не начнёт с навигации.
       */}
      <TabBar
        items={tabs.map((item) => ({
          id: item.id,
          label: t(item.labelKey),
          icon: item.icon,
          // Счётчик отвечает на вопрос «есть ли работа» без открытия вкладки: до него
          // приходилось обходить все три по очереди.
          count: badgeFor(item.id, badges),
        }))}
        active={active}
        onSelect={(next) => navigate(() => selectTab(next), 'fade')}
      />
    </>
  )
}

/**
 * Раздел «Управление» — это два разных занятия: посмотреть, всё ли в порядке, и подвигать
 * рычаги. Раньше они шли одной лентой, и чтобы добраться до техработ, приходилось
 * пролистать сводку целиком. Открывается на сводке: с неё начинается утро, а рычаги
 * трогают, когда уже знают зачем.
 */
function ControlTab({ userId }: { userId: string }) {
  const [sub, setSub] = useState<'summary' | 'levers'>('summary')

  return (
    <>
      <div className="screen-top">
        <ScreenHeader
          title={t('controlTitle')}
          tabs={
            <Tabs
              items={[
                { id: 'summary', label: t('controlTabSummary') },
                { id: 'levers', label: t('controlTabLevers') },
              ]}
              active={sub}
              onSelect={setSub}
            />
          }
        />
      </div>
      {sub === 'summary' ? <OverviewScreen /> : <ControlScreen userId={userId} />}
    </>
  )
}

/**
 * Числа на вкладках. Запрашиваются один раз при открытии: мини-апп живёт минуты, и
 * опрос ради счётчика, который человек и так увидит, войдя во вкладку, не нужен.
 */
function useBadges(): Badges {
  const [badges, setBadges] = useState<Badges>({ complaints: 0, support: 0 })

  useEffect(() => {
    // Счётчики — украшение: их отказ не должен ничего ломать и ничего сообщать.
    fetchBadges()
      .then(setBadges)
      .catch(() => undefined)
  }, [])

  return badges
}

function badgeFor(tab: Tab, badges: Badges): number {
  if (tab === 'complaints') return badges.complaints
  if (tab === 'support') return badges.support
  return 0
}

/**
 * Единственный экран, который видно в обычном браузере, — и потому единственный, который
 * оформлен не по теме Telegram, а по-своему, как страница самого StudentHub.
 *
 * Причина простая: снаружи Telegram никакой темы Telegram нет. Переменные `--tg-theme-*`
 * подставляются запасными значениями (telegram/webapp.ts), и экран получался белым листом
 * с чёрным текстом и замком — ни на мини-апп, ни на продукт не похоже. Здесь показывать
 * себя продолжением клиента нечему, поэтому марка, тёмное полотно и свет за значком берутся
 * те же, что на заставке запуска (index.html) и на сайте.
 */
function Outside() {
  return (
    <div className="outside">
      <div className="outside-inner">
        <p className="outside-mark">
          {/* Обойма вокруг знака «SH» (левые 23.5% логотипа): ореол позиционируется от неё
              и выходит за её края. */}
          <span className="outside-halo-box" aria-hidden>
            <span className="outside-halo" />
          </span>
          {/* Логотип для тёмного фона: полотно этого экрана тёмное в обеих темах клиента. */}
          <img className="outside-logo" src={logoUrl} alt="StudentHub" width={825} height={192} />
        </p>
        <h1>{t('outsideTitle')}</h1>
        <p className="outside-hint">{t('outsideHint')}</p>
        <p className="outside-body">{t('outsideBody')}</p>
        <p className="outside-footer">© StudentHub 2026 · Мехман Джафари</p>
      </div>
    </div>
  )
}
