import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { NextIntlClientProvider } from 'next-intl'
import type { ComponentProps } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import BarChart from './bar-chart'
import { chartPalette } from './palette'

const palette = chartPalette(false)

// В jsdom нет раскладки: ширина контейнера — ноль, и у оси величины не было бы места
// ни под одно деление. Полотно меряет ширину через getBoundingClientRect — даём ему
// ширину карточки.
beforeEach(() => {
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue(
    DOMRect.fromRect({ width: 600, height: 260 }),
  )
})
afterEach(() => vi.restoreAllMocks())

/** Содержимое подсказки (вне неё те же тексты есть в скрытой таблице данных). */
const tooltip = () => within(document.querySelector('.jc-tooltip') as HTMLElement)

function renderBar(props: Partial<ComponentProps<typeof BarChart>> = {}) {
  return render(
    <NextIntlClientProvider locale="ru" messages={{}}>
      <BarChart
        ariaLabel="Посещаемость по группам"
        palette={palette}
        labels={['ИС-21', 'ИС-22', 'ИС-23']}
        values={[92, 85, 78]}
        {...props}
      />
    </NextIntlClientProvider>,
  )
}

/** Подсказку открываем с клавиатуры: стрелка по сфокусированному полотну. */
async function focusFirstBar() {
  const user = userEvent.setup()
  await user.tab()
  await user.keyboard('{ArrowRight}')
}

describe('BarChart', () => {
  it('рисует полотно с именем и всеми дорожками в таблице данных', () => {
    renderBar()
    expect(screen.getByRole('figure', { name: 'Посещаемость по группам' })).toBeInTheDocument()
    const table = screen.getByRole('table', { hidden: true })
    for (const name of ['ИС-21', 'ИС-22', 'ИС-23']) {
      expect(within(table).getByRole('rowheader', { name, hidden: true })).toBeInTheDocument()
    }
  })

  it('с числами у полос прячет ось величины, подписи дорожек оставляет', () => {
    const { container } = renderBar({ valueLabel: (v) => `${v}%` })
    // Число у конца каждой полосы — в формате вызывающего экрана.
    const labels = [...container.querySelectorAll('.jc-label')].map((n) => n.textContent)
    expect(labels).toEqual(['92%', '85%', '78%'])
    expect(container.querySelectorAll('.jc-axis[data-position="bottom"] text')).toHaveLength(0)
    expect(container.querySelectorAll('.jc-axis[data-position="left"] text')).toHaveLength(3)
  })

  it('без чисел у полос величину несёт ось', () => {
    const { container } = renderBar()
    expect(container.querySelectorAll('.jc-label')).toHaveLength(0)
    expect(
      container.querySelectorAll('.jc-axis[data-position="bottom"] text').length,
    ).toBeGreaterThan(1)
  })

  it('в подсказке — дорожка, число и имя ряда без технического «value»', async () => {
    renderBar({ seriesName: '%', valueLabel: (v) => `${v}%` })
    await focusFirstBar()
    // Число без единицы из `valueLabel`: её называет имя ряда, иначе вышло бы «92% %».
    expect(tooltip().getByText('ИС-21')).toBeInTheDocument()
    expect(tooltip().getByText('92')).toBeInTheDocument()
    expect(tooltip().getByText('%')).toBeInTheDocument()
    expect(tooltip().queryByText('value')).not.toBeInTheDocument()
  })

  it('без данных показывает пустое состояние', () => {
    renderBar({ labels: [], values: [] })
    expect(screen.getByRole('status')).toHaveTextContent('Нет данных')
  })
})
