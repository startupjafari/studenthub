import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { NextIntlClientProvider } from 'next-intl'
import type { ComponentProps } from 'react'
import { describe, expect, it } from 'vitest'
import FunnelChart from './funnel-chart'
import { chartPalette } from './palette'

const palette = chartPalette(false)

function renderFunnel(props: Partial<ComponentProps<typeof FunnelChart>> = {}) {
  return render(
    <NextIntlClientProvider locale="ru" messages={{}}>
      <FunnelChart
        ariaLabel="Воронка откликов"
        palette={palette}
        labels={['Отправлено', 'Просмотрено', 'Интервью', 'Найм']}
        values={[120, 80, 30, 6]}
        {...props}
      />
    </NextIntlClientProvider>,
  )
}

describe('FunnelChart', () => {
  it('рисует полотно с именем и шагами в таблице данных', () => {
    renderFunnel()
    expect(screen.getByRole('figure', { name: 'Воронка откликов' })).toBeInTheDocument()
    expect(screen.getByRole('table', { hidden: true })).toHaveTextContent('Интервью')
  })

  it('в подсказке значение подписано тем, что считаем', async () => {
    const user = userEvent.setup()
    renderFunnel({ seriesName: 'Откликов' })
    await user.tab()
    await user.keyboard('{ArrowDown}')
    const tooltip = within(document.querySelector('.jc-tooltip') as HTMLElement)
    expect(tooltip.getByText('Откликов')).toBeInTheDocument()
    expect(tooltip.queryByText('Значение')).not.toBeInTheDocument()
  })

  it('без шагов показывает пустое состояние', () => {
    renderFunnel({ labels: [], values: [] })
    expect(screen.getByRole('status')).toHaveTextContent('Нет данных')
  })
})
