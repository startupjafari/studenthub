/**
 * Фирменный знак StudentHub — изометрическая «SH»: объёмная синяя «S» и «H».
 *
 * Жил внутри `common/qr/qr-image.ts` и был виден только в центре QR-кодов. Документы,
 * которые платформа выгружает наружу (план брендирования, этап A2), обязаны нести тот же
 * знак, а два одинаковых рисунка в разных файлах расходятся при первой же правке —
 * поэтому фигура живёт здесь, а QR и PDF берут её отсюда.
 *
 * Геометрия та же, что в `apps/web/public/brand/mark-*.svg`: грани знака, обведённые по
 * исходному логотипу, в системе координат 442×437. Растрового файла в API нет — знак
 * собирается путями и растрируется на месте (`brand-logo.ts`).
 */

/** Ширина и высота знака в его собственной системе координат. */
const MARK_WIDTH = 442
const MARK_HEIGHT = 437

/** Подложка иконки приложения — та же, что у PWA, iOS и Android. */
export const BRAND_PLATE = '#0f172a'
const WHITE = '#ffffff'

/**
 * Логотип нарисован под тёмный фон: «H» в нём белая. На светлом (бланк, QR) она
 * исчезла бы, поэтому там «H» тёмная — как в светлой теме сайта.
 */
export type BrandMarkTone = 'onDark' | 'onLight'

const H_COLORS: Record<BrandMarkTone, { face: string; side: string }> = {
  onDark: { face: '#fdfdfd', side: '#d9e7fb' },
  onLight: { face: '#0f172a', side: '#334155' },
}

/**
 * Грани знака. У `id` градиентов префикс знака: в одном SVG знак стоит рядом с чужой
 * разметкой, и короткий id вроде `mid` мог бы совпасть с её собственным. Два знака одного
 * тона в документе дают одинаковые определения — это безвредно.
 */
function markShapes(tone: BrandMarkTone): string {
  const h = H_COLORS[tone]
  const mid = `sh-${tone}-mid`
  const bottom = `sh-${tone}-bottom`
  return [
    `<defs>`,
    `<linearGradient id="${mid}" x1="14" y1="124" x2="160" y2="271" gradientUnits="userSpaceOnUse"><stop stop-color="#01c8fd"/><stop offset="1" stop-color="#0072fc"/></linearGradient>`,
    `<linearGradient id="${bottom}" x1="-2" y1="256" x2="151" y2="378" gradientUnits="userSpaceOnUse"><stop stop-color="#01b4fc"/><stop offset="1" stop-color="#0067fd"/></linearGradient>`,
    `</defs>`,
    // «S»: верхняя грань, её изнанка, средняя полоса, правая стенка, нижняя полоса.
    `<path d="M214 0 214 70 73 157 0 125Z" fill="#00b3fb"/>`,
    `<path d="M214 70 214 102 103 169 73 157Z" fill="#0068dc"/>`,
    `<path d="M0 125 73 157 103 169 214 228 148 273 0 197Z" fill="url(#${mid})"/>`,
    `<path d="M214 228 214 437 148 399 148 273Z" fill="#0059fb"/>`,
    `<path d="M0 238 148 316 148 399 0 315Z" fill="url(#${bottom})"/>`,
    // «H»: лицевая грань с перекладиной и правая стойка — светлый верх, затенённый низ.
    `<path d="M242 7 308 49 308 159 378 193 378 279 308 241 308 393 242 434Z" fill="${h.face}"/>`,
    `<path d="M378 89 442 125 442 148 378 166Z" fill="${h.face}"/>`,
    `<path d="M378 166 442 148 442 313 378 352Z" fill="${h.side}"/>`,
  ].join('')
}

/** Знак, вписанный в квадрат со стороной `box` с левым верхним углом в (x, y). */
function placedMark(tone: BrandMarkTone, x: number, y: number, box: number): string {
  const scale = box / MARK_WIDTH
  // Знак чуть ниже, чем широк: досаживаем по вертикали, чтобы он стоял по центру.
  const dy = ((MARK_WIDTH - MARK_HEIGHT) / 2) * scale
  return `<g transform="translate(${x} ${y + dy}) scale(${scale})">${markShapes(tone)}</g>`
}

/**
 * Бейдж для центра QR-кода: белая скруглённая плашка со знаком.
 * Координаты — в модулях QR, поэтому размер и центр приходят снаружи.
 */
export function brandMarkBadge(centre: number, span: number): string {
  const x = centre - span / 2
  const markSize = span * 0.66
  const mx = centre - markSize / 2

  return [
    `<g>`,
    `<rect x="${x}" y="${x}" width="${span}" height="${span}" rx="${span * 0.26}" fill="${WHITE}"/>`,
    placedMark('onLight', mx, mx, markSize),
    `</g>`,
  ].join('')
}

export type BrandMarkVariant = 'plate' | 'glyph'

/**
 * Самостоятельный знак квадратом — для шапки документа.
 *
 * `plate` — знак на тёмной скруглённой плашке: узнаётся как иконка приложения, держится
 * на любом фоне. `glyph` — только знак, без подложки, в светлом варианте: для бланка, где
 * цветной квадрат в углу выглядит инородно.
 */
export function brandMarkSvg(sizePx: number, variant: BrandMarkVariant = 'plate'): string {
  const inner =
    variant === 'plate'
      ? [
          `<rect width="24" height="24" rx="6" fill="${BRAND_PLATE}"/>`,
          placedMark('onDark', 4.2, 4.2, 15.6),
        ].join('')
      : placedMark('onLight', 0, 0, 24)

  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${sizePx}" height="${sizePx}" viewBox="0 0 24 24">`,
    inner,
    `</svg>`,
  ].join('')
}
