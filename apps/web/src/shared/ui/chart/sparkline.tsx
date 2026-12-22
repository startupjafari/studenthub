'use client'

import { useMemo } from 'react'
import { ChartReferenceDot, Sparkline as JcSparkline } from '@jafari/charts'
import { cn } from '../../lib/utils'
import { useChartTheme } from './use-chart-theme'
import { CHART_ANIMATION, useChartKitTheme, useChartLocale } from './chart-kit'

/** Точка ряда: `i` — позиция по X (числовая ось), `v` — значение. */
type PlotRow = { i: number; v: number }

/** Высота полотна — слот спарклайна в плитке показателя (`h-7`). */
const HEIGHT = 28

/**
 * Спарклайн плитки показателя: тренд без осей, подписей и подсказки. Линия — в
 * приглушённом тоне, последняя точка — акцентом (контракт stat tile): читатель видит
 * форму ряда и то, где он сейчас.
 *
 * Вход линии анимирован (300 мс) и выключается при `prefers-reduced-motion` самим
 * полотном.
 */
export default function Sparkline({
  values,
  ariaLabel,
  className,
}: {
  values: number[]
  ariaLabel: string
  className?: string
}) {
  const { palette } = useChartTheme()
  const theme = useChartKitTheme(palette)
  const { locale } = useChartLocale()
  const rows = useMemo<PlotRow[]>(() => values.map((v, i) => ({ i, v })), [values])

  const last = rows[rows.length - 1]
  if (rows.length < 2 || !last) return null

  return (
    // Имя спарклайна — на обёртке с role="img", как и прежде. Само полотно `inert`: плитка
    // бывает ссылкой, и фокусируемая поверхность графика внутри <a> стала бы вложенным
    // интерактивным элементом, а скринридер прочитал бы название дважды.
    <span role="img" aria-label={ariaLabel} className={cn('block', className)}>
      <span inert className="block">
        <JcSparkline<PlotRow>
          data={rows}
          xKey="i"
          yKey="v"
          color={palette.muted}
          height={HEIGHT}
          theme={theme}
          locale={locale}
          animation={CHART_ANIMATION}
        >
          {/* Кольцо цветом карточки: точка остаётся читаемой поверх линии. */}
          <ChartReferenceDot x={last.i} y={last.v} r={3} color={palette.series[0]} />
        </JcSparkline>
      </span>
    </span>
  )
}
