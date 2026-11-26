'use client'

import { useMemo } from 'react'
import { AreaChart } from '@jafari/charts'
import { hiddenKeys, integerTickCount, toRows, type ChartSeries } from './chart-data'
import type { ChartPalette } from './palette'
import { CHART_ANIMATION, ChartTooltip, useChartKitTheme, useChartLocale } from './chart-kit'

export type { ChartSeries as LineSeries }

/**
 * Строка данных так, как её видит типизация полотна: ключи серий — числовые поля.
 * Подпись корзины (`label`) на деле строка; полотно читает её как категорию, потому
 * что тип оси задан явно (`xAxis.type`).
 */
type PlotRow = Record<string, number>

/**
 * Временной ряд. Рисуется областями, а не линиями, но заливка включается только
 * когда на графике осталась одна видимая серия: у нескольких заливки перекрываются и
 * врут о величине. Поэтому клик по легенде не просто гасит линию — он превращает
 * график в «одну серию с заливкой», и это самый быстрый способ разглядеть форму.
 *
 * `syncId` связывает все временные панели дашборда: курсор над одной датой
 * показывает эту же дату на остальных — рост, активность и поток жалоб читаются
 * как один срез, а не как три независимые картинки. Панели связываются по подписи
 * корзины, поэтому у связанных графиков подписи должны совпадать (общий период).
 *
 * Легенда — системная `ChartLegend` над графиком: полотно своей не рисует, а
 * выключенные (`hidden`) и наведённую (`focus`) серии получает пропсами.
 */
export default function LineChart({
  labels,
  series,
  palette,
  height = 260,
  ariaLabel,
  syncId,
  focus = null,
}: {
  labels: string[]
  series: ChartSeries[]
  palette: ChartPalette
  height?: number
  ariaLabel: string
  /** Общий идентификатор синхронизации курсора между графиками одного периода. */
  syncId?: string
  /** Серия под курсором в легенде: остальные уходят в фон. */
  focus?: string | null
}) {
  const theme = useChartKitTheme(palette)
  const { locale, nf } = useChartLocale()
  const rows = useMemo(() => toRows(labels, series) as unknown as PlotRow[], [labels, series])
  const visible = series.filter((s) => !s.hidden)
  const filled = visible.length === 1
  const config = useMemo(
    () =>
      series.map((s) => ({
        key: s.key,
        label: s.label,
        color: s.color,
        // Тип у серии, а не у графика: смена «линия ↔ область» не пересоздаёт полотно,
        // а переводит марки анимацией.
        type: filled ? ('area' as const) : ('line' as const),
      })),
    [series, filled],
  )
  const tickCount = integerTickCount(visible.flatMap((s) => s.values))

  return (
    <AreaChart<PlotRow>
      data={rows}
      xKey="label"
      series={config}
      height={height}
      title={ariaLabel}
      theme={theme}
      locale={locale}
      animation={CHART_ANIMATION}
      // Прямые отрезки между точками: сглаживание рисовало бы значения между корзинами,
      // которых в данных нет.
      curve="linear"
      xAxis={{ type: 'category' }}
      // Ноль на оси всегда: посещаемость 80→92 % без нуля выглядела бы обвалом и взлётом.
      yAxis={{ tickCount, includeZero: true }}
      legend={false}
      hiddenSeries={hiddenKeys(series)}
      highlightedSeries={focus}
      syncId={syncId}
      valueFormatter={(v) => nf.format(v)}
      tooltip={{
        render: (data) => (
          <ChartTooltip
            title={data.title}
            items={data.rows.map((r) => ({
              key: r.key,
              label: r.label,
              value: r.value,
              color: r.color,
            }))}
          />
        ),
      }}
    />
  )
}
