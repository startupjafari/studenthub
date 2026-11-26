import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { NextIntlClientProvider } from 'next-intl'
import type { ComponentProps } from 'react'
import { describe, expect, it } from 'vitest'
import type { ChartSeries } from './chart-data'
import { chartPalette } from './palette'
import StackedBarChart from './stacked-bar-chart'

const palette = chartPalette(false)

/** Содержимое подсказки (вне неё те же тексты есть в скрытой таблице данных). */
const tooltip = () => within(document.querySelector('.jc-tooltip') as HTMLElement)

const SERIES: ChartSeries[] = [
  { key: 'USED', label: 'Использовано', color: palette.status.good, values: [21, 14] },
  { key: 'EXPIRED', label: 'Истекло', color: palette.status.serious, values: [8, 3] },
]

function renderStack(props: Partial<ComponentProps<typeof StackedBarChart>> = {}) {
  return render(
    <NextIntlClientProvider locale="ru" messages={{}}>
      <StackedBarChart
        ariaLabel="Инвайты"
        palette={palette}
        labels={['27 июл.', '03 авг.']}
        series={SERIES}
        totalLabel="всего"
        {...props}
      />
    </NextIntlClientProvider>,
  )
}

describe('StackedBarChart', () => {
  it('в подсказке — сегменты корзины и их сумма с подписью экрана', async () => {
    const user = userEvent.setup()
    renderStack()
    await user.tab()
    await user.keyboard('{ArrowRight}')
    expect(tooltip().getByText('27 июл.')).toBeInTheDocument()
    expect(tooltip().getByText('Использовано')).toBeInTheDocument()
    expect(tooltip().getByText('29')).toBeInTheDocument()
    expect(tooltip().getByText('всего')).toBeInTheDocument()
  })

  it('выключенная в легенде серия уходит с полотна, сумма — за видимыми', async () => {
    const user = userEvent.setup()
    renderStack({ series: SERIES.map((s) => ({ ...s, hidden: s.key === 'EXPIRED' })) })
    const row = within(screen.getByRole('table', { hidden: true })).getAllByRole('row', {
      hidden: true,
    })[1]
    expect(row).toHaveTextContent('—')
    await user.tab()
    await user.keyboard('{ArrowRight}')
    // Один видимый сегмент: строка суммы совпала бы с ним и не выводится.
    expect(tooltip().getByText('Использовано')).toBeInTheDocument()
    expect(tooltip().queryByText('всего')).not.toBeInTheDocument()
  })

  it('наведение на легенду гасит остальные серии', () => {
    const { container } = renderStack({ focus: 'USED' })
    const dimmed = container.querySelectorAll('.jc-series[data-jc-dim]')
    expect(dimmed.length).toBeGreaterThan(0)
  })

  it('без корзин показывает пустое состояние', () => {
    renderStack({ labels: [], series: [] })
    expect(screen.getByRole('status')).toHaveTextContent('Нет данных')
  })
})
