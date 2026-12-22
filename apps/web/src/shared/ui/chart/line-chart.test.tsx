import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { NextIntlClientProvider } from 'next-intl'
import type { ReactNode } from 'react'
import { describe, expect, it } from 'vitest'
import { ChartLegend } from './chart-legend'
import type { ChartSeries } from './chart-data'
import LineChart from './line-chart'
import { chartPalette } from './palette'
import { useSeriesToggle } from './use-series-toggle'

const palette = chartPalette(false)
const LABELS = ['01 авг.', '02 авг.', '03 авг.']

function withIntl(node: ReactNode, locale = 'ru') {
  return (
    <NextIntlClientProvider locale={locale} messages={{}}>
      {node}
    </NextIntlClientProvider>
  )
}

/** Панель так, как её собирают дашборды: системная легенда над полотном. */
function Panel({ series }: { series: Omit<ChartSeries, 'hidden'>[] }) {
  const { hidden, toggle, focus, setFocus } = useSeriesToggle()
  const withHidden = series.map((s) => ({ ...s, hidden: hidden.has(s.key) }))
  return (
    <>
      <ChartLegend
        hidden={hidden}
        onToggle={toggle}
        onFocusChange={setFocus}
        items={withHidden.map((s) => ({ key: s.key, label: s.label, color: s.color, line: true }))}
      />
      <LineChart
        ariaLabel="Рост пользователей"
        labels={LABELS}
        palette={palette}
        series={withHidden}
        focus={focus}
      />
    </>
  )
}

const SERIES = [
  { key: 'students', label: 'Студенты', color: palette.series[0], values: [1200, 1500, 1800] },
  { key: 'teachers', label: 'Преподаватели', color: palette.series[1], values: [30, 31, 35] },
]

/** Скрытая таблица данных — текстовый эквивалент полотна для скринридера. */
function dataTable() {
  return screen.getByRole('table', { hidden: true })
}

describe('LineChart', () => {
  it('рисует полотно с именем и таблицей данных по локали', () => {
    render(withIntl(<Panel series={SERIES} />))
    expect(screen.getByRole('figure', { name: 'Рост пользователей' })).toBeInTheDocument()
    const table = dataTable()
    expect(
      within(table).getByRole('columnheader', { name: 'Студенты', hidden: true }),
    ).toBeInTheDocument()
    // Числа — через Intl активной локали: в русской разряды делит неразрывный пробел.
    expect(within(table).getByText(/^1\s500$/)).toBeInTheDocument()
  })

  it('клик по легенде выключает серию на полотне (aria-pressed)', async () => {
    const user = userEvent.setup()
    render(withIntl(<Panel series={SERIES} />))
    const toggle = screen.getByRole('button', { name: /Преподаватели/ })
    expect(toggle).toHaveAttribute('aria-pressed', 'true')

    await user.click(toggle)

    expect(toggle).toHaveAttribute('aria-pressed', 'false')
    // Выключенная серия остаётся колонкой таблицы, но значений у неё больше нет.
    const cells = within(dataTable()).getAllByRole('row', { hidden: true })[1]
    expect(cells).toHaveTextContent('—')
    expect(cells).not.toHaveTextContent('30')

    await user.click(toggle)
    expect(toggle).toHaveAttribute('aria-pressed', 'true')
    expect(within(dataTable()).getAllByRole('row', { hidden: true })[1]).toHaveTextContent('30')
  })

  it('без данных показывает пустое состояние, а не пустое полотно', () => {
    render(withIntl(<LineChart ariaLabel="Пусто" labels={[]} palette={palette} series={[]} />))
    expect(screen.getByRole('status')).toHaveTextContent('Нет данных')
  })

  it('встроенные тексты полотна — на языке интерфейса', () => {
    // next-intl отдаёт для казахского тег платформы `kk` — его и понимает полотно.
    render(withIntl(<LineChart ariaLabel="Бос" labels={[]} palette={palette} series={[]} />, 'kk'))
    expect(screen.getByRole('status')).not.toHaveTextContent('Нет данных')
  })
})
