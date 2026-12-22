import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { ChartTooltip, chartTheme, type ChartTooltipProps } from './chart-kit'
import { chartPalette } from './palette'

// Подсказка — единственная часть графика, которую видно только под курсором,
// поэтому её содержимое проверяем рендером, а не глазами на скриншоте.

function show(props: Partial<ChartTooltipProps>) {
  return render(<ChartTooltip items={[]} {...props} />)
}

const item = (key: string, value: string, label?: string) => ({
  key,
  value,
  label,
  color: '#2a78d6',
})

describe('ChartTooltip', () => {
  it('значение ведёт, подпись серии следует', () => {
    show({ title: '12 авг.', items: [item('students', '5', 'Студенты')] })
    expect(screen.getByText('12 авг.')).toBeInTheDocument()
    const value = screen.getByText('5')
    expect(value).toBeInTheDocument()
    // Подпись стоит после значения, а не перед ним.
    expect(value.nextElementSibling).toHaveTextContent('Студенты')
  })

  it('у одной серии без имени подпись корзины не дублируется', () => {
    // Горизонтальные полосы: имя серии там повторяло бы заголовок — «Группы · Группы».
    show({ title: 'Группы', items: [item('value', '15')], marker: false })
    expect(screen.getAllByText('Группы')).toHaveLength(1)
    expect(screen.getByText('15')).toBeInTheDocument()
  })

  it('у стека показывает сумму по корзине', () => {
    show({
      title: '27 июл.',
      total: '29',
      totalLabel: 'всего',
      items: [item('USED', '21', 'Использовано'), item('EXPIRED', '8', 'Истекло')],
    })
    expect(screen.getByText('29')).toBeInTheDocument()
    expect(screen.getByText('всего')).toBeInTheDocument()
  })

  it('сумму по одной серии не показывает — целое и часть совпали бы', () => {
    show({
      title: '27 июл.',
      total: '21',
      totalLabel: 'всего',
      items: [item('USED', '21', 'Использовано')],
    })
    expect(screen.queryByText('всего')).not.toBeInTheDocument()
  })

  it('без значений ничего не рисует', () => {
    const { container } = show({ items: [] })
    expect(container).toBeEmptyDOMElement()
  })

  it('пропуски в ряду отбрасывает, а не показывает прочерком', () => {
    // Скрытая серия и корзина без отметок приходят от полотна значением «—».
    show({
      title: '12 авг.',
      items: [item('dau', '4', 'За сутки'), item('wau', '—', 'За неделю')],
    })
    expect(screen.queryByText('За неделю')).not.toBeInTheDocument()
    expect(screen.getByText('За сутки')).toBeInTheDocument()
  })
})

describe('chartTheme', () => {
  it('отдаёт полотну провалидированные слоты палитры в их порядке', () => {
    // Порядок слотов — механизм CVD-безопасности: встроенная палитра библиотеки его
    // подменить не должна.
    for (const dark of [false, true]) {
      const palette = chartPalette(dark)
      expect(chartTheme(palette).tokens?.series).toEqual(palette.series)
    }
  })

  it('текст графика — нейтральными тонами палитры, поверхности — токенами темы', () => {
    const palette = chartPalette(false)
    const tokens = chartTheme(palette).tokens
    expect(tokens?.textPrimary).toBe(palette.ink)
    expect(tokens?.textSecondary).toBe(palette.axis)
    expect(tokens?.grid).toBe(palette.grid)
    // Поверхности следуют за `.dark` сами, без перерисовки графика.
    expect(tokens?.background).toBe('var(--card)')
    expect(tokens?.border).toBe('var(--border)')
  })

  it('тема полотна следует за режимом приложения', () => {
    expect(chartTheme(chartPalette(false)).mode).toBe('auto')
  })
})
