'use client'

import { useMemo } from 'react'
import { StackedBarChart as JcStackedBarChart } from '@jafari/charts'
import { hiddenKeys, integerTickCount, toRows, type ChartSeries } from './chart-data'
import type { ChartPalette } from './palette'
import { CHART_ANIMATION, ChartTooltip, useChartKitTheme, useChartLocale } from './chart-kit'

export type { ChartSeries as StackSeries }

/** Строка данных для типизации полотна: ключи серий — числовые поля (см. line-chart). */
type PlotRow = Record<string, number>

// Стековые колонки для «часть-целое по корзинам»: статусы инвайтов по неделям.
// Цвета сегментов — статусная палитра (это состояния, не серии), поэтому в легенде
// они обязательно с подписью, а не одним цветом. Скругление верха стека и зазор цветом
// карточки между сегментами полотно рисует само — и переносит скругление на новую
// верхнюю серию, когда прежнюю выключили в легенде.
export default function StackedBarChart({
  labels,
  series,
  palette,
  height = 260,
  ariaLabel,
  totalLabel,
  focus = null,
}: {
  labels: string[]
  series: ChartSeries[]
  palette: ChartPalette
  height?: number
  ariaLabel: string
  /** Подпись строки «всего» в подсказке: у стека сумма — и есть целое. */
  totalLabel?: string
  focus?: string | null
}) {
  const theme = useChartKitTheme(palette)
  const { locale, nf } = useChartLocale()
  const rows = useMemo(() => toRows(labels, series), [labels, series])
  const config = useMemo(
    () => series.map((s) => ({ key: s.key, label: s.label, color: s.color })),
    [series],
  )
  const visible = series.filter((s) => !s.hidden)

  // Высота колонки — сумма видимых сегментов: по ней и считаем, дробить ли шаг оси.
  const totals = labels.map((_, i) =>
    visible.reduce((acc, s) => acc + (Number(rows[i]?.[s.key] ?? 0) || 0), 0),
  )

  return (
    <JcStackedBarChart<PlotRow>
      data={rows as unknown as PlotRow[]}
      xKey="label"
      series={config}
      height={height}
      title={ariaLabel}
      theme={theme}
      locale={locale}
      animation={CHART_ANIMATION}
      legend={false}
      hiddenSeries={hiddenKeys(series)}
      highlightedSeries={focus}
      barRadius={4}
      maxBarSize={24}
      xAxis={{ type: 'category' }}
      yAxis={{ tickCount: integerTickCount(totals) }}
      valueFormatter={(v) => nf.format(v)}
      tooltip={{
        render: (data, active) => (
          <ChartTooltip
            title={data.title}
            items={data.rows.map((r) => ({
              key: r.key,
              label: r.label,
              value: r.value,
              color: r.color,
            }))}
            total={nf.format(totals[active.position] ?? 0)}
            totalLabel={totalLabel}
          />
        ),
      }}
    />
  )
}
