import { BRAND_PLATE, brandMarkBadge, brandMarkSvg } from './brand-mark'

// Грани знака: по ним проверяем, что в разметку попал именно он, а не пустая группа.
const S_TOP = 'M214 0 214 70 73 157 0 125Z'
const H_FACE = 'M242 7 308 49 308 159 378 193 378 279 308 241 308 393 242 434Z'
// Цвет лицевой грани «H»: белая — на тёмном, тёмная — на светлом.
const H_ON_DARK = `${H_FACE}" fill="#fdfdfd"`
const H_ON_LIGHT = `${H_FACE}" fill="#0f172a"`

describe('фирменный знак', () => {
  describe('бейдж для QR', () => {
    it('это белая плашка со знаком в светлом варианте', () => {
      const badge = brandMarkBadge(10, 6)
      expect(badge).toContain('fill="#ffffff"')
      expect(badge).toContain(S_TOP)
      // Белая «H» на белой плашке пропала бы.
      expect(badge).toContain(H_ON_LIGHT)
      expect(badge).not.toContain(H_ON_DARK)
    })

    it('центрируется и масштабируется по переданным координатам модулей', () => {
      // span 6 вокруг центра 10 → плашка от 7 до 13, знак вписан в 66% стороны.
      const badge = brandMarkBadge(10, 6)
      expect(badge).toContain('x="7" y="7" width="6" height="6"')
      expect(badge).toContain(`scale(${(6 * 0.66) / 442})`)
    })
  })

  describe('самостоятельный знак', () => {
    it('вариант plate — тёмная подложка со знаком для тёмного фона', () => {
      const svg = brandMarkSvg(96)
      expect(svg).toContain(`rx="6" fill="${BRAND_PLATE}"`)
      expect(svg).toContain(S_TOP)
      expect(svg).toContain(H_ON_DARK)
    })

    it('вариант glyph — знак без подложки, «H» тёмная', () => {
      const svg = brandMarkSvg(96, 'glyph')
      expect(svg).not.toContain('rx="6"')
      expect(svg).toContain(S_TOP)
      expect(svg).toContain(H_ON_LIGHT)
    })

    it('размер попадает в атрибуты, а viewBox остаётся 24×24', () => {
      const svg = brandMarkSvg(240)
      expect(svg).toContain('width="240" height="240"')
      expect(svg).toContain('viewBox="0 0 24 24"')
    })
  })
})
