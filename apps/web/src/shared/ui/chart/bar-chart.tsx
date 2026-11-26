'use client'

import { useMemo } from 'react'
import { ChartAxis, HorizontalBarChart } from '@jafari/charts'
import { integerTickCount } from './chart-data'
import type { ChartPalette } from './palette'
import { CHART_ANIMATION, ChartTooltip, useChartKitTheme, useChartLocale } from './chart-kit'

/** Строка полотна: `label` — подпись дорожки (категория), `value` — величина. */
type PlotRow = { label: string; value: number }

// Горизонтальный бар для задачи «сравнить величину»: одна серия — один тон. Категориальные
// цвета здесь врали бы — вузы и действия не «разные сущности со своей идентичностью», а
// одна величина, и её несут длина полосы и число у её конца.
//
// Горизонтальная ориентация выбрана из-за длинных подписей (названия вузов, имена
// действий в аудите): в колонках они встают под углом и перестают читаться. Подпись
// длиннее оси полотно обрезает многоточием; полное название — в подсказке и в скрытой
// таблице для скринридера.
export default function BarChart({
  labels,
  values,
  palette,
  height = 260,
  ariaLabel,
  seriesName,
  valueLabel,
}: {
  labels: string[]
  values: number[]
  palette: ChartPalette
  height?: number
  ariaLabel: string
  /**
   * Подпись ряда в подсказке. Ряд здесь один, поэтому по умолчанию подпись не выводится
   * вовсе — категория уже стоит заголовком подсказки, а техническое имя поля данных
   * («value») пользователю показывать нельзя.
   */
  seriesName?: string
  /**
   * Число у конца полосы. Нужно там, где величины близки: 94 вуза по ~1300
   * пользователей дают визуально одинаковые полосы, и длина перестаёт что-либо
   * сообщать. С числами ось величины и сетка становятся лишними — их убираем,
   * иначе одна и та же величина подписана дважды.
   */
  valueLabel?: (value: number) => string
}) {
  const theme = useChartKitTheme(palette)
  const { locale, nf } = useChartLocale()
  // Подписи повторяются: на платформе двести вузов, и одноимённые среди них есть
  // («Агротехнический колледж»). Полотно различает дорожки по позиции, а не по подписи.
  const rows = useMemo<PlotRow[]>(
    () => labels.map((label, i) => ({ label, value: values[i] ?? 0 })),
    [labels, values],
  )
  const format = valueLabel ?? ((v: number) => nf.format(v))

  return (
    <HorizontalBarChart<PlotRow>
      data={rows}
      xKey="label"
      yKey="value"
      // Имя ряда — заголовок колонки в скрытой таблице для скринридера; в подсказку оно
      // попадает, только если задано явно (см. `seriesName`).
      label={seriesName ?? ariaLabel}
      color={palette.series[0]}
      height={height}
      title={ariaLabel}
      theme={theme}
      locale={locale}
      animation={CHART_ANIMATION}
      legend={false}
      // Скругление только на конце данных; полосу не даём распухать на весь слот —
      // остаток дорожки остаётся воздухом.
      barRadius={4}
      maxBarSize={24}
      labels={!!valueLabel}
      valueFormatter={(v) => format(v)}
      xAxis={{ type: 'category' }}
      // С числами у полос ось величины и сетку убираем — величина уже подписана. Ось
      // подписей дорожек тогда рисуется дочерним `ChartAxis`: у горизонтального бара
      // встроенная левая ось выключается вместе с осью величины.
      yAxis={valueLabel ? { hidden: true } : { tickCount: integerTickCount(values) }}
      grid={valueLabel ? false : { vertical: true, horizontal: false }}
      tooltip={{
        render: (data, active) => (
          <ChartTooltip
            title={data.title}
            // Одна серия: ключ-кружок ничего не различает, а имя — только если задано.
            marker={false}
            items={data.rows.map((r) => ({
              key: r.key,
              label: seriesName,
              // В подсказке — само число, а единицу называет `seriesName` («85 %»):
              // формат подписи у полосы (`valueLabel`) уже содержит её и удвоил бы.
              value: nf.format(rows[active.position]?.value ?? 0),
              color: r.color,
            }))}
          />
        ),
      }}
    >
      {valueLabel ? <ChartAxis position="left" /> : null}
    </HorizontalBarChart>
  )
}
