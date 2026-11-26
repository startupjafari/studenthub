// Преобразования данных для графиков. Полотно (Jafari Charts) принимает не «подписи +
// серии», а массив строк-объектов (одна строка = одна корзина по X), поэтому раскладка
// живёт здесь: это чистые функции, их можно проверить тестом без монтирования полотна.

export interface ChartSeries {
  key: string
  label: string
  color: string
  /** null — у корзины нет значения: линия прерывается, а не падает в ноль. */
  values: Array<number | null>
  /** Скрыта переключателем в легенде. */
  hidden?: boolean
}

/** Строка данных полотна: подпись корзины плюс значение каждой серии по её ключу. */
export type ChartRow = { label: string } & Record<string, number | string | null>

/**
 * Ряды полотна из подписей и серий. Скрытые серии остаются в строках: их прячет
 * `hiddenSeries` полотна, и когда читатель включает серию обратно, данные уже есть —
 * пересборки массива и повторной анимации входа не происходит.
 */
export function toRows(labels: string[], series: readonly ChartSeries[]): ChartRow[] {
  return labels.map((label, i) => {
    const row: ChartRow = { label }
    // Нет точки — ноль (ряд короче подписей); явный null — пропуск, его полотно рисует
    // разрывом линии.
    for (const s of series) {
      const value = s.values[i]
      row[s.key] = value === undefined ? 0 : value
    }
    return row
  })
}

/** Ключи серий, выключенных в легенде, — в том виде, в каком их ждёт `hiddenSeries`. */
export function hiddenKeys(series: readonly ChartSeries[]): string[] {
  return series.filter((s) => s.hidden).map((s) => s.key)
}

/**
 * Число делений оси величины, при котором шаг не дробится.
 *
 * Счётчики (заявки, пользователи, события) — целые, а ось по умолчанию берёт пять
 * делений и на маленьком максимуме дробит шаг: при максимуме 2 появлялись деления
 * «0,5» и «1,5» — половина заявки. Пока все значения целые и максимум меньше пяти,
 * просим ровно столько делений, сколько единиц в максимуме. Дробные ряды (средние,
 * доли) оставляем на обычных пяти делениях: там дробный шаг честен.
 */
export function integerTickCount(values: Iterable<number | null>, count = 5): number {
  let max = 0
  for (const v of values) {
    if (v === null || !Number.isFinite(v)) continue
    if (!Number.isInteger(v)) return count
    max = Math.max(max, Math.abs(v))
  }
  return Math.max(1, Math.min(count, Math.ceil(max)))
}
