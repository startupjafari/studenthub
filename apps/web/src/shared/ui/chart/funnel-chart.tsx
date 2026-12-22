'use client'

import { useMemo } from 'react'
import { FunnelChart as JcFunnelChart } from '@jafari/charts'
import type { ChartPalette } from './palette'
import { CHART_ANIMATION, useChartKitTheme, useChartLocale } from './chart-kit'

/** Строка полотна: шаг воронки и сколько до него дошло. */
type PlotRow = { label: string; value: number }

/**
 * Воронка: сколько дошло до каждого шага, по порядку шагов. В отличие от полос, она
 * сразу отвечает и на второй вопрос — где теряем: доля от первого шага и потери между
 * шагами подписаны на самом полотне, а не считаются в уме.
 *
 * Значения — накопительные («дошло до шага»), иначе форма воронки врёт: отклик,
 * который сейчас на интервью, прошёл и просмотр, и подборку.
 */
export default function FunnelChart({
  labels,
  values,
  palette,
  height = 260,
  ariaLabel,
  seriesName,
}: {
  labels: string[]
  values: number[]
  palette: ChartPalette
  height?: number
  ariaLabel: string
  /** Что считаем («Откликов») — подпись значения в подсказке вместо безликого «Значение». */
  seriesName?: string
}) {
  const theme = useChartKitTheme(palette)
  const { locale, nf } = useChartLocale()
  const rows = useMemo<PlotRow[]>(
    () => labels.map((label, i) => ({ label, value: values[i] ?? 0 })),
    [labels, values],
  )
  const messages = useMemo(() => (seriesName ? { value: seriesName } : undefined), [seriesName])

  return (
    <JcFunnelChart<PlotRow>
      data={rows}
      labelKey="label"
      valueKey="value"
      // Одна величина — один тон: шаги различает место в воронке, а не цвет.
      color={palette.series[0]}
      height={height}
      title={ariaLabel}
      theme={theme}
      locale={locale}
      messages={messages}
      animation={CHART_ANIMATION}
      valueFormatter={(v) => nf.format(v)}
    />
  )
}
