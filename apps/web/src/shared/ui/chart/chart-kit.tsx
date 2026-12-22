'use client'

import { useMemo } from 'react'
import { useLocale } from 'next-intl'
import { createTheme, type Theme } from '@jafari/charts'
import type { ChartPalette } from './palette'

// Общая часть полотен: тема Jafari Charts, анимация, числа по локали и подсказка. Держим
// её отдельно, чтобы полотна не расходились в мелочах, и вне `index.ts`: здесь всё, что
// тянет `@jafari/charts`, а он попадает в приложение только динамическим импортом.

/** Длительность анимации входа и перехода между периодами (DESIGN_SYSTEM §12). */
export const ANIMATION_MS = 300

/**
 * Анимация полотна. При `prefers-reduced-motion` Jafari Charts выключает её сам — и
 * переходы данных, и CSS-переходы внутри графика, — поэтому своего хука здесь не нужно.
 */
export const CHART_ANIMATION = { duration: ANIMATION_MS } as const

/**
 * Тень и скругление подсказки — как у парящей поверхности системы (§5.2: `shadow-lg`,
 * `rounded-xl`). Значения, а не классы: подсказку рисует сама библиотека.
 */
const TOOLTIP_SHADOW = '0 10px 15px -3px rgb(0 0 0 / 0.1), 0 4px 6px -4px rgb(0 0 0 / 0.1)'
const TOOLTIP_RADIUS = 'calc(var(--radius) * 1.4)'

/**
 * Тема полотна из палитры системы.
 *
 * Цвета данных — из `palette.ts` (провалидированные слоты и шкала), а не встроенная
 * палитра библиотеки: порядок слотов — механизм CVD-безопасности. Палитра уже выбрана
 * под активную тему (`useChartTheme`), поэтому тема полотна просто повторяет её значения.
 * Поверхности и рамка подсказки — токенами темы приложения: в `.dark` они меняются сами.
 */
export function chartTheme(palette: ChartPalette): Theme {
  return createTheme({
    series: palette.series,
    // Фон под графиком: кольцо вокруг точки под курсором и зазор между сегментами стека
    // рисуются цветом карточки — визуально это пустота, а не рамка.
    background: 'var(--card)',
    surface: 'color-mix(in oklab, var(--popover) 95%, transparent)',
    border: 'var(--border)',
    // Текст графика — нейтральными `ink`/`axis`, а не цветом данных (§12).
    textPrimary: palette.ink,
    textSecondary: palette.axis,
    textMuted: palette.axis,
    grid: palette.grid,
    axis: palette.grid,
    crosshair: palette.axis,
    track: palette.muted,
    focus: 'var(--ring)',
    fontFamily: 'inherit',
    tooltipRadius: TOOLTIP_RADIUS,
    tooltipShadow: TOOLTIP_SHADOW,
  })
}

/** Тема полотна, пересчитанная только при смене палитры (смене темы приложения). */
export function useChartKitTheme(palette: ChartPalette): Theme {
  return useMemo(() => chartTheme(palette), [palette])
}

/**
 * Локаль полотна и формат чисел. `useLocale()` отдаёт языковой тег платформы (`kk` для
 * казахского) — ровно то, что нужно `Intl` и встроенным текстам Jafari Charts
 * (FRONTEND_RULES §10).
 */
export function useChartLocale(): { locale: string; nf: Intl.NumberFormat } {
  const locale = useLocale()
  const nf = useMemo(() => new Intl.NumberFormat(locale), [locale])
  return { locale, nf }
}

export interface ChartTooltipItem {
  key: string
  /** Подпись серии. Пустая — не выводится: у одиночной серии её роль играет заголовок. */
  label?: string
  /** Значение, уже отформатированное полотном. */
  value: string
  color: string
}

export interface ChartTooltipProps {
  title?: string
  items: readonly ChartTooltipItem[]
  /** Сумма по корзине — осмысленно для стека («часть-целое»). */
  total?: string
  totalLabel?: string
  /**
   * Цветной ключ перед значением. У графика с одной серией он не различает ничего:
   * подпись корзины уже названа сверху, и ключ остаётся лишним пятном.
   */
  marker?: boolean
}

/** Значение, которого у корзины нет: так его отдаёт полотно для пропуска в ряду. */
export const MISSING_VALUE = '—'

/**
 * Содержимое подсказки под курсором. Рамку, фон и положение даёт полотно (поверхность —
 * токенами темы через `chartTheme`), здесь — только строки: значение ведёт, подпись
 * следует; цвета текста — токенами (§12), а не цветом данных.
 */
export function ChartTooltip({
  title,
  items,
  total,
  totalLabel,
  marker = true,
}: ChartTooltipProps) {
  // Пропуск в ряду (скрытая неделя, null) не показываем нулём — его просто нет.
  const shown = items.filter((item) => item.value !== MISSING_VALUE)
  if (!shown.length) return null

  return (
    <div className="flex flex-col">
      {title && <p className="mb-1.5 text-[0.6875rem] text-muted-foreground">{title}</p>}
      <ul className="flex flex-col gap-1">
        {shown.map((item) => (
          <li key={item.key} className="flex items-center gap-2 text-xs">
            {marker && (
              <span
                aria-hidden
                className="size-2 shrink-0 rounded-full"
                style={{ backgroundColor: item.color }}
              />
            )}
            <span className="font-semibold tabular-nums text-foreground">{item.value}</span>
            {item.label && <span className="text-muted-foreground">{item.label}</span>}
          </li>
        ))}
        {total !== undefined && shown.length > 1 && (
          <li className="mt-1 flex items-center gap-2 border-t border-border pt-1 text-xs">
            {marker && <span className="size-2 shrink-0" aria-hidden />}
            <span className="font-semibold tabular-nums text-foreground">{total}</span>
            <span className="text-muted-foreground">{totalLabel}</span>
          </li>
        )}
      </ul>
    </div>
  )
}
