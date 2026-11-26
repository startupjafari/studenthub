import { render, screen } from '@testing-library/react'
import { NextIntlClientProvider } from 'next-intl'
import { describe, expect, it } from 'vitest'
import Sparkline from './sparkline'

function renderSpark(values: number[]) {
  return render(
    <NextIntlClientProvider locale="ru" messages={{}}>
      <a href="/platform-admin/users">
        <Sparkline values={values} ariaLabel="новые за 14 дней" />
      </a>
    </NextIntlClientProvider>,
  )
}

describe('Sparkline', () => {
  it('называет себя одной картинкой, а полотно внутри недоступно для фокуса', () => {
    const { container } = renderSpark([3, 5, 4, 8, 6])
    const img = screen.getByRole('img', { name: 'новые за 14 дней' })
    expect(img).toBeInTheDocument()
    // Плитка — ссылка: фокусируемая поверхность графика внутри <a> была бы вложенным
    // интерактивным элементом.
    const surface = container.querySelector('.jc-root')
    expect(surface?.closest('[inert]')).not.toBeNull()
  })

  it('отмечает последнюю точку акцентом', () => {
    const { container } = renderSpark([3, 5, 4, 8, 6])
    expect(container.querySelector('circle.jc-ring')).not.toBeNull()
  })

  it('по одной точке тренда нет — ничего не рисует', () => {
    const { container } = renderSpark([7])
    expect(container.querySelector('[role="img"]')).toBeNull()
  })
})
