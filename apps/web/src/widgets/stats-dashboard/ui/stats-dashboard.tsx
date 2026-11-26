'use client'

import { useMemo } from 'react'
import dynamic from 'next/dynamic'
import { useQuery } from '@tanstack/react-query'
import { useFormatter, useLocale, useTranslations } from 'next-intl'
import {
  AlertTriangle,
  BookOpen,
  Building2,
  CalendarClock,
  ClipboardList,
  DoorClosed,
  GraduationCap,
  Percent,
  Users,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { useAppSelector } from '../../../shared/store'
import { fetchUniversityStats, universityKeys } from '../../../entities/university'
import {
  fetchApplicationsFlow,
  fetchAttendanceBreakdown,
  fetchAttendanceTrend,
  fetchExamResults,
  fetchRoomLoad,
  fetchUniversityInvitesFunnel,
  fetchUniversityOverview,
  universityAnalyticsKeys,
} from '../../../entities/analytics'
import {
  Badge,
  Button,
  EmptyState,
  MetricTile,
  Progress,
  SectionPanel,
  Skeleton,
} from '../../../shared/ui'
import {
  ChartLegend,
  DAY_GROUPS,
  HOUR_LABELS,
  averageDay,
  useChartTheme,
  useSeriesToggle,
  weekdayAverages,
  type ChartSeries,
} from '../../../shared/ui/chart'

// Полотна графиков (Jafari Charts) — только на клиенте, со скелетоном
// (docs/FRONTEND_RULES.md §4, §11).
// Опции у каждого вызова свои: SWC-трансформ next/dynamic читает их статически и
// принимает только объектный литерал на месте — вынесенная в переменную общая
// константа роняет сборку («next/dynamic options must be an object literal»).
const BarChart = dynamic(() => import('../../../shared/ui/chart/bar-chart'), {
  ssr: false,
  loading: () => <Skeleton className="h-64 w-full" />,
})
const LineChart = dynamic(() => import('../../../shared/ui/chart/line-chart'), {
  ssr: false,
  loading: () => <Skeleton className="h-64 w-full" />,
})
const StackedBarChart = dynamic(() => import('../../../shared/ui/chart/stacked-bar-chart'), {
  ssr: false,
  loading: () => <Skeleton className="h-64 w-full" />,
})

// Сколько групп показываем на графике посещаемости: больше не влезает в читаемую высоту,
// а нужны худшие — сервер уже отдаёт группы по возрастанию посещаемости.
const WORST_GROUPS = 12
/** Окно рядов по неделям: 12 ≈ семестр. */
const TREND_WEEKS = 12
/**
 * Линий в тренде посещаемости. Категориальных слотов в палитре ровно три, и их
 * порядок — механизм CVD-безопасности (shared/ui/chart/palette.ts): рисовать больше
 * серий значило бы брать цвета «на глаз». Показываем три худших факультета — именно
 * им нужно внимание; остальные видны в структуре посещаемости рядом.
 */
const TREND_FACULTIES = 3

/**
 * Дашборд администратора вуза (docs/PROJECT.md §12.1).
 *
 * Три слоя: живые показатели дня, структура вуза, и панели-агрегаты, каждая из
 * которых отвечает на один управленческий вопрос. Плитки и панели — системные
 * `MetricTile` / `SectionPanel`, чтобы дашборд вуза, аналитика факультета и обзор
 * документов читались одной шкалой.
 */
export function StatsDashboard() {
  const t = useTranslations('Stats')
  const tErr = useTranslations('Errors')
  const tCommon = useTranslations('Common')
  const { palette } = useChartTheme()
  const universityId = useAppSelector((s) => s.auth.universityId)

  const stats = useQuery({
    queryKey: universityKeys.stats(universityId ?? ''),
    queryFn: () => fetchUniversityStats(universityId as string),
    enabled: !!universityId,
  })
  // Плитки и худшие группы — одним агрегатом вуза с кэшем на сервере. Раньше здесь
  // уходил `GET /analytics/faculty` на каждый факультет, а посещаемость вуза считалась
  // невзвешенным средним групп и расходилась с трендом ниже.
  const overview = useQuery({
    queryKey: universityAnalyticsKeys.overview(),
    queryFn: fetchUniversityOverview,
    enabled: !!universityId,
  })
  const analyticsLoading = overview.isPending && !!universityId

  const attendanceRate = overview.data?.attendanceRate ?? null
  // Без данных — прочерк, а не 0: при сбое запроса «0 работ на проверке» выдавал бы
  // ошибку за спокойный день.
  const submissionsPending = overview.data?.submissionsPending ?? null
  const examsUpcoming = overview.data?.examsUpcoming ?? null
  const atRisk = overview.data?.atRisk ?? []
  // Сервер уже отдаёт группы по возрастанию посещаемости.
  const worst = (overview.data?.groups ?? []).slice(0, WORST_GROUPS)

  if (!universityId) return <EmptyState title={t('noUniversity')} />
  if (stats.isError) {
    return (
      <EmptyState
        title={tErr('INTERNAL_ERROR')}
        action={<Button onClick={() => stats.refetch()}>{tCommon('retry')}</Button>}
      />
    )
  }

  const structure: { key: string; value: number | null; icon: LucideIcon }[] = [
    { key: 'faculties', value: stats.data?.faculties ?? null, icon: Building2 },
    { key: 'groups', value: stats.data?.groups ?? null, icon: Users },
    { key: 'students', value: stats.data?.students ?? null, icon: GraduationCap },
    { key: 'teachers', value: stats.data?.teachers ?? null, icon: BookOpen },
    { key: 'rooms', value: stats.data?.rooms ?? null, icon: DoorClosed },
  ]

  return (
    <div className="flex flex-col gap-4">
      {/* Живые показатели — впереди структуры: за ними приходят каждый день, а число
          факультетов меняется раз в год. */}
      <div className="grid gap-3 sm:grid-cols-3">
        <MetricTile
          index={0}
          icon={Percent}
          tone="text-info"
          label={t('attendanceRate')}
          value={attendanceRate === null ? null : `${attendanceRate}%`}
          loading={analyticsLoading}
        />
        <MetricTile
          index={1}
          icon={ClipboardList}
          tone="text-warning"
          label={t('submissionsPending')}
          value={submissionsPending}
          loading={analyticsLoading}
        />
        <MetricTile
          index={2}
          icon={CalendarClock}
          label={t('examsUpcoming')}
          value={examsUpcoming}
          loading={analyticsLoading}
        />
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {structure.map((tile, i) => (
          <MetricTile
            key={tile.key}
            index={i}
            icon={tile.icon}
            label={t(tile.key)}
            value={tile.value}
            loading={stats.isLoading}
          />
        ))}
      </div>

      {/* Динамика — во всю ширину: тренд читают первым, и линии на половине карточки
          сплющиваются до неразличимых. */}
      <AttendanceTrendPanel />

      <div className="grid gap-4 lg:grid-cols-2">
        <AttendanceBreakdownPanel />
        <SectionPanel
          title={t('attendanceByGroup')}
          subtitle={t('attendanceByGroupHint')}
          bodyClassName={FILL_BODY}
        >
          {analyticsLoading ? (
            <Skeleton fill className="min-h-64" />
          ) : overview.isError ? (
            <Failed onRetry={() => overview.refetch()} />
          ) : worst.length === 0 ? (
            <Empty text={t('noAttendance')} />
          ) : (
            <BarChart
              ariaLabel={t('attendanceByGroup')}
              palette={palette}
              height={Math.max(200, worst.length * 26 + 40)}
              labels={worst.map((g) => g.name)}
              values={worst.map((g) => g.attendanceRate)}
              seriesName={t('percentShort')}
              // Проценты у полос: у худших групп разброс в единицы процентов, и
              // сравнивать их по длине полосы бесполезно — нужна цифра.
              valueLabel={(v) => `${v}${t('percentShort')}`}
            />
          )}
        </SectionPanel>
      </div>

      <RoomLoadPanel />

      <div className="grid gap-4 lg:grid-cols-2">
        <ExamResultsPanel />
        <ApplicationsFlowPanel />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <InvitesFunnelPanel />
        <SectionPanel title={t('atRiskTitle')} subtitle={t('atRiskHint')} bodyClassName={FILL_BODY}>
          {analyticsLoading ? (
            <Skeleton fill className="min-h-64" />
          ) : overview.isError ? (
            <Failed onRetry={() => overview.refetch()} />
          ) : atRisk.length === 0 ? (
            <Empty text={t('atRiskEmpty')} />
          ) : (
            <ul className="flex flex-col divide-y divide-border">
              {atRisk.map((g) => (
                <li key={g.groupId} className="flex items-center gap-3 py-2.5">
                  <AlertTriangle className="size-4 shrink-0 text-warning" aria-hidden />
                  <span className="min-w-0 flex-1 truncate text-sm font-medium">{g.name}</span>
                  <Badge variant="outline">{g.attendanceRate}%</Badge>
                </li>
              ))}
            </ul>
          )}
        </SectionPanel>
      </div>
    </div>
  )
}

/**
 * Тело панели растягивается на всю карточку. В сетке из двух колонок карточки
 * равняются по высокой, и заглушка «данных нет» иначе висела бы прижатой к шапке,
 * а под ней оставалось полкарточки пустоты. С растянутым телом `Empty` центрируется
 * (`m-auto`) в том самом пустом месте. На содержимое это не влияет: список и полотно
 * графика в колонке-флексе встают так же, как в обычном блоке.
 */
const FILL_BODY = 'flex flex-1 flex-col'

/**
 * Делитель средних суток для расписания: сетка покрывает ОДНУ неделю, поэтому каждый
 * день недели в ней ровно один. У журнала событий на месте этих единиц стоит число
 * календарных дат, и его считает сервер (shared/ui/chart/day-profile.ts).
 */
const SCHEDULE_WEEK = [1, 1, 1, 1, 1, 1, 1]

/** Подписи дней недели в порядке сетки (0 = понедельник), ключи словаря Stats. */
const WEEKDAY_KEYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'] as const

// ── Панели ───────────────────────────────────────────────────────────────────

/** 1. Стало лучше или хуже: посещаемость по неделям, худшие факультеты линиями. */
function AttendanceTrendPanel() {
  const t = useTranslations('Stats')
  const fmt = useFormatter()
  const { palette } = useChartTheme()
  const q = useQuery({
    queryKey: universityAnalyticsKeys.attendanceTrend(TREND_WEEKS),
    queryFn: () => fetchAttendanceTrend(TREND_WEEKS),
  })

  // Худшие — по последней известной неделе: сравнивать по среднему за семестр значит
  // прятать факультет, который просел только что.
  const ranked = [...(q.data?.series ?? [])]
    .filter((s) => lastValue(s.points) !== null)
    .sort((a, b) => (lastValue(a.points) ?? 0) - (lastValue(b.points) ?? 0))
    .slice(0, TREND_FACULTIES)

  // Сетка недель общая у всех рядов (сервер отдаёт каждую неделю окна, пустую — null),
  // поэтому подписи берутся у любого ряда, а точки ложатся на свои недели.
  const labels = (ranked[0]?.points ?? []).map((p) =>
    fmt.dateTime(new Date(p.at), { day: 'numeric', month: 'short' }),
  )
  const series: ChartSeries[] = ranked.map((s, i) => ({
    key: s.facultyId,
    label: s.name,
    color: palette.series[i % palette.series.length] as string,
    values: s.points.map((p) => p.value),
  }))

  return (
    <SectionPanel title={t('trendTitle')} subtitle={t('trendHint')} bodyClassName={FILL_BODY}>
      {q.isPending ? (
        <Skeleton fill className="min-h-64" />
      ) : q.isError ? (
        <Failed onRetry={() => q.refetch()} />
      ) : series.length === 0 ? (
        <Empty text={t('noAttendance')} />
      ) : (
        <>
          <ChartLegend
            className="mb-2"
            items={series.map((s) => ({
              key: s.key,
              label: s.label,
              color: s.color,
              line: true,
              value: `${lastValue(s.values.map((value) => ({ value }))) ?? 0}%`,
            }))}
          />
          <LineChart
            ariaLabel={t('trendTitle')}
            palette={palette}
            labels={labels}
            series={series}
          />
        </>
      )}
    </SectionPanel>
  )
}

/** 2. Прогул и опоздание — разные проблемы: структура посещаемости по факультетам. */
function AttendanceBreakdownPanel() {
  const t = useTranslations('Stats')
  const { palette } = useChartTheme()
  const q = useQuery({
    queryKey: universityAnalyticsKeys.attendanceBreakdown(),
    queryFn: fetchAttendanceBreakdown,
  })
  const items = q.data?.items ?? []

  // Статусы — состояния, а не серии: цвета берём из статусной части палитры и
  // обязательно дублируем подписью в легенде.
  const series: ChartSeries[] = [
    { key: 'present', label: t('attPresent'), color: palette.status.good, values: items.map((i) => i.present) }, // prettier-ignore
    { key: 'late', label: t('attLate'), color: palette.status.warning, values: items.map((i) => i.late) }, // prettier-ignore
    { key: 'excused', label: t('attExcused'), color: palette.status.serious, values: items.map((i) => i.excused) }, // prettier-ignore
    { key: 'absent', label: t('attAbsent'), color: palette.status.critical, values: items.map((i) => i.absent) }, // prettier-ignore
  ]

  return (
    <SectionPanel
      title={t('breakdownTitle')}
      subtitle={t('breakdownHint')}
      bodyClassName={FILL_BODY}
    >
      {q.isPending ? (
        <Skeleton fill className="min-h-64" />
      ) : q.isError ? (
        <Failed onRetry={() => q.refetch()} />
      ) : items.length === 0 ? (
        <Empty text={t('noAttendance')} />
      ) : (
        <>
          <ChartLegend
            className="mb-2"
            items={series.map((s) => ({ key: s.key, label: s.label, color: s.color }))}
          />
          <StackedBarChart
            ariaLabel={t('breakdownTitle')}
            palette={palette}
            labels={items.map((i) => i.name)}
            series={series}
            totalLabel={t('totalLabel')}
          />
        </>
      )}
    </SectionPanel>
  )
}

/**
 * 3. Хватает ли помещений: сколько пар идёт одновременно в каждый час.
 *
 * Раньше здесь стояла теплокарта 7×24, и она не отвечала на свой же вопрос: занятость
 * почти вся лежала в одном шаге шкалы, поэтому поле выглядело однотонным, число
 * показывалось только по наведению, а на широкой карточке клетки расходились в
 * столбики точек. Величина теперь закодирована положением по оси, а не оттенком:
 * профиль суток виден без наведения, пики читаются цифрами.
 *
 * Будни и выходные — отдельными рядами: у расписания это две разные формы, а не шум.
 * Значения — среднее за один такой день (будней пять, выходных два), иначе ряд
 * сравнивал бы размер группы дней, а не плотность занятий.
 */
function RoomLoadPanel() {
  const t = useTranslations('Stats')
  const locale = useLocale()
  const { palette } = useChartTheme()
  const { hidden, toggle, focus, setFocus } = useSeriesToggle()
  const q = useQuery({ queryKey: universityAnalyticsKeys.roomLoad(), queryFn: fetchRoomLoad })

  // Сетка расписания — одна неделя, поэтому делитель по единице на день недели:
  // каждый понедельник в ней ровно один (shared/ui/chart/day-profile.ts).
  const gridData = useMemo(
    () => (q.data ? { cells: q.data.grid, days: SCHEDULE_WEEK } : undefined),
    [q.data],
  )
  const weekdays = useMemo(() => weekdayAverages(gridData), [gridData])

  // Пар в час — величина мелкая и дробная: округление до целого превратило бы
  // половину ряда в нули, поэтому точность выбирается по величине.
  const nf = useMemo(
    () =>
      new Intl.NumberFormat(locale, {
        maximumFractionDigits: Math.max(...weekdays, 0) < 10 ? 1 : 0,
      }),
    [locale, weekdays],
  )

  const series = useMemo(
    () =>
      DAY_GROUPS.map((group, i) => {
        const { days, hours } = averageDay(gridData, group.dows)
        return {
          key: group.key,
          label: t(`series_${group.key}`),
          // Цвет по индексу ключа, а не по позиции в выборке: выключенный ряд не
          // перекрашивает оставшийся.
          color: palette.series[i] ?? palette.series[0],
          hidden: hidden.has(group.key),
          values: hours,
          // Выходные без единой пары — обычное расписание, а не «нет данных»: ряд
          // по нулю ничего не сообщает и только делит масштаб пополам.
          empty: days === 0 || hours.every((v) => v === 0),
        }
      }).filter((s) => !s.empty),
    [gridData, hidden, palette, t],
  )

  return (
    <SectionPanel
      title={t('roomLoadTitle')}
      subtitle={
        q.data ? t('roomLoadHintWithPeak', { peak: q.data.peak, rooms: q.data.rooms }) : t('roomLoadHint') // prettier-ignore
      }
      bodyClassName={FILL_BODY}
    >
      {q.isPending ? (
        <Skeleton fill className="min-h-64" />
      ) : q.isError ? (
        <Failed onRetry={() => q.refetch()} />
      ) : !q.data || q.data.peak === 0 ? (
        <Empty text={t('noSchedule')} />
      ) : (
        <div className="grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
          <div>
            <ChartLegend
              className="mb-3"
              hidden={hidden}
              onToggle={toggle}
              onFocusChange={setFocus}
              items={series.map((s) => ({
                key: s.key,
                label: s.label,
                color: s.color,
                line: true,
                value: nf.format(s.values.reduce((a, b) => a + b, 0)),
              }))}
            />
            {/* Без `syncId`: по X часы суток, а не даты — курсор временных панелей
                встал бы здесь в чужую координату. */}
            <LineChart
              ariaLabel={t('roomLoadTitle')}
              labels={HOUR_LABELS}
              palette={palette}
              series={series}
              height={240}
              focus={focus}
            />
          </div>
          <div className="flex min-w-0 flex-col gap-2">
            <p className="text-xs text-muted-foreground">{t('roomLoadByWeekday')}</p>
            <BarChart
              ariaLabel={t('roomLoadByWeekday')}
              palette={palette}
              height={7 * 30 + 24}
              labels={WEEKDAY_KEYS.map((k) => t(k))}
              values={weekdays}
              valueLabel={(v) => nf.format(v)}
            />
          </div>
        </div>
      )}
    </SectionPanel>
  )
}

/** 4. Не сколько экзаменов, а чем кончились: исход сессии по факультетам. */
function ExamResultsPanel() {
  const t = useTranslations('Stats')
  const { palette } = useChartTheme()
  const q = useQuery({
    queryKey: universityAnalyticsKeys.examResults(),
    queryFn: fetchExamResults,
  })
  const items = q.data?.items ?? []
  const series: ChartSeries[] = [
    { key: 'passed', label: t('examPassed'), color: palette.status.good, values: items.map((i) => i.passed) }, // prettier-ignore
    { key: 'retake', label: t('examRetake'), color: palette.status.warning, values: items.map((i) => i.retake) }, // prettier-ignore
    { key: 'absent', label: t('examAbsent'), color: palette.status.serious, values: items.map((i) => i.absent) }, // prettier-ignore
    { key: 'failed', label: t('examFailed'), color: palette.status.critical, values: items.map((i) => i.failed) }, // prettier-ignore
  ]

  return (
    <SectionPanel
      title={t('examResultsTitle')}
      subtitle={t('examResultsHint')}
      bodyClassName={FILL_BODY}
    >
      {q.isPending ? (
        <Skeleton fill className="min-h-64" />
      ) : q.isError ? (
        <Failed onRetry={() => q.refetch()} />
      ) : items.length === 0 ? (
        <Empty text={t('noExamResults')} />
      ) : (
        <>
          <ChartLegend
            className="mb-2"
            items={series.map((s) => ({ key: s.key, label: s.label, color: s.color }))}
          />
          <StackedBarChart
            ariaLabel={t('examResultsTitle')}
            palette={palette}
            labels={items.map((i) => i.name)}
            series={series}
            totalLabel={t('totalLabel')}
          />
        </>
      )}
    </SectionPanel>
  )
}

/** 5. Успевает ли деканат: поступление, закрытие и просрочка заявок по неделям. */
function ApplicationsFlowPanel() {
  const t = useTranslations('Stats')
  const fmt = useFormatter()
  const { palette } = useChartTheme()
  const q = useQuery({
    queryKey: universityAnalyticsKeys.applicationsFlow(TREND_WEEKS),
    queryFn: () => fetchApplicationsFlow(TREND_WEEKS),
  })
  const points = q.data?.points ?? []
  const labels = points.map((p) => fmt.dateTime(new Date(p.at), { day: 'numeric', month: 'short' }))
  const series: ChartSeries[] = [
    { key: 'submitted', label: t('appsSubmitted'), color: palette.series[0], values: points.map((p) => p.submitted) }, // prettier-ignore
    { key: 'closed', label: t('appsClosed'), color: palette.series[2], values: points.map((p) => p.closed) }, // prettier-ignore
    { key: 'overdue', label: t('appsOverdue'), color: palette.status.critical, values: points.map((p) => p.overdue) }, // prettier-ignore
  ]
  const empty = points.every((p) => p.submitted === 0 && p.closed === 0)

  return (
    <SectionPanel title={t('appsFlowTitle')} subtitle={t('appsFlowHint')} bodyClassName={FILL_BODY}>
      {q.isPending ? (
        <Skeleton fill className="min-h-64" />
      ) : q.isError ? (
        <Failed onRetry={() => q.refetch()} />
      ) : empty ? (
        <Empty text={t('noApplications')} />
      ) : (
        <>
          <ChartLegend
            className="mb-2"
            items={series.map((s) => ({
              key: s.key,
              label: s.label,
              color: s.color,
              line: true,
              value: String(s.values.reduce<number>((a, b) => a + (b ?? 0), 0)),
            }))}
          />
          <LineChart
            ariaLabel={t('appsFlowTitle')}
            palette={palette}
            labels={labels}
            series={series}
          />
        </>
      )}
    </SectionPanel>
  )
}

/** 6. Доходят ли приглашённые до регистрации: воронка инвайтов вуза. */
function InvitesFunnelPanel() {
  const t = useTranslations('Stats')
  const q = useQuery({
    queryKey: universityAnalyticsKeys.invitesFunnel(),
    queryFn: fetchUniversityInvitesFunnel,
  })
  const d = q.data

  return (
    <SectionPanel title={t('invitesTitle')} subtitle={t('invitesHint')} bodyClassName={FILL_BODY}>
      {q.isPending ? (
        <Skeleton fill className="min-h-40" />
      ) : q.isError ? (
        <Failed onRetry={() => q.refetch()} />
      ) : !d || d.total === 0 ? (
        <Empty text={t('noInvites')} />
      ) : (
        <div className="flex flex-col gap-3">
          {/* Конверсия — главное число панели: остальные строки объясняют, куда делись
              непринятые приглашения. */}
          <div className="flex items-baseline justify-between gap-3">
            <span className="text-xs text-muted-foreground">{t('invitesConversion')}</span>
            <span className="text-2xl leading-none font-semibold tabular-nums">
              {d.conversion}%
            </span>
          </div>
          <Progress value={d.conversion} indicatorClassName="bg-success" />
          <ul className="flex flex-col divide-y divide-border text-sm">
            <FunnelRow label={t('invitesIssued')} value={d.total} />
            <FunnelRow label={t('invitesUsed')} value={d.used} />
            <FunnelRow label={t('invitesPending')} value={d.pending} />
            <FunnelRow label={t('invitesExpired')} value={d.expired} />
            <FunnelRow label={t('invitesRevoked')} value={d.revoked} />
          </ul>
        </div>
      )}
    </SectionPanel>
  )
}

// ── Мелочи ───────────────────────────────────────────────────────────────────

function FunnelRow({ label, value }: { label: string; value: number }) {
  return (
    <li className="flex items-center justify-between gap-3 py-2">
      <span className="text-muted-foreground">{label}</span>
      <span className="font-medium tabular-nums">{value}</span>
    </li>
  )
}

// `m-auto` центрирует заглушку в свободном месте растянутого тела панели (FILL_BODY):
// в колонке-флексе автоотступы съедают его поровну сверху и снизу. Там, где тело не
// растянуто, вертикальные автоотступы дают ноль — остаётся прежний вид.
function Empty({ text }: { text: string }) {
  return <p className="m-auto py-8 text-center text-sm text-muted-foreground">{text}</p>
}

/**
 * Сбой запроса панели. Раньше упавший запрос проваливался в ветку «данных нет» —
 * «никто не в зоне риска», «посещаемость не отмечали» — и выдавал сбой за хорошую новость.
 */
function Failed({ onRetry }: { onRetry: () => void }) {
  const t = useTranslations('Common')
  return (
    <div className="m-auto flex flex-col items-center gap-3 py-8 text-center">
      <p className="text-sm text-muted-foreground">{t('error')}</p>
      <Button size="sm" variant="outline" onClick={onRetry}>
        {t('retry')}
      </Button>
    </div>
  )
}

/** Последнее известное значение ряда: недели без отметок (null) пропускаются. */
function lastValue(points: { value: number | null }[]): number | null {
  for (let i = points.length - 1; i >= 0; i -= 1) {
    const value = points[i]?.value
    if (value !== null && value !== undefined) return value
  }
  return null
}
