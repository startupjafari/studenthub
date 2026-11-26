import { describe, expect, it } from 'vitest'
import { hiddenKeys, integerTickCount, toRows, type ChartSeries } from './chart-data'

function series(over: Partial<ChartSeries> & { key: string }): ChartSeries {
  return { label: over.key, color: '#000000', values: [], ...over }
}

describe('toRows', () => {
  it('раскладывает серии в строки по корзинам', () => {
    const rows = toRows(
      ['01 авг', '02 авг'],
      [series({ key: 'students', values: [3, 5] }), series({ key: 'staff', values: [1, 0] })],
    )
    expect(rows).toEqual([
      { label: '01 авг', students: 3, staff: 1 },
      { label: '02 авг', students: 5, staff: 0 },
    ])
  })

  it('добирает нулями серию короче подписей', () => {
    // Ряды с сервера уже досыпаны нулями, но панель успевает отрисоваться на
    // частичных данных — дыра в строке уронила бы шкалу, а не показала провал.
    const rows = toRows(['пн', 'вт', 'ср'], [series({ key: 'dau', values: [4] })])
    expect(rows.map((r) => r.dau)).toEqual([4, 0, 0])
  })

  it('явный null остаётся пропуском, а не нулём', () => {
    // Неделя без отметок — «нечего считать»: линия рвётся, а не падает в 0 %.
    const rows = toRows(['пн', 'вт', 'ср'], [series({ key: 'rate', values: [null, 80, null] })])
    expect(rows.map((r) => r.rate)).toEqual([null, 80, null])
  })

  it('скрытые серии остаются в строках', () => {
    // Их прячет `hiddenSeries` полотна: когда серию включают обратно, данные уже есть
    // и повторной анимации входа не происходит.
    const rows = toRows(['пн'], [series({ key: 'wau', values: [7], hidden: true })])
    expect(rows[0]?.wau).toBe(7)
  })
})

describe('hiddenKeys', () => {
  it('отдаёт ключи серий, выключенных в легенде', () => {
    expect(
      hiddenKeys([
        series({ key: 'dau' }),
        series({ key: 'wau', hidden: true }),
        series({ key: 'mau', hidden: false }),
      ]),
    ).toEqual(['wau'])
  })
})

describe('integerTickCount', () => {
  it('на маленьком целом максимуме не дробит шаг оси', () => {
    // Максимум 2 заявки: деления 0 · 1 · 2, а не 0 · 0,5 · 1 · 1,5 · 2.
    expect(integerTickCount([0, 2, 1])).toBe(2)
    expect(integerTickCount([3, null, 1])).toBe(3)
  })

  it('на большом максимуме оставляет обычные пять делений', () => {
    expect(integerTickCount([120, 340, 90])).toBe(5)
  })

  it('дробные ряды не трогает — там дробный шаг честен', () => {
    expect(integerTickCount([0.4, 1.2])).toBe(5)
  })

  it('пустой или нулевой ряд даёт одно деление, а не ноль', () => {
    expect(integerTickCount([])).toBe(1)
    expect(integerTickCount([0, 0, null])).toBe(1)
  })
})
