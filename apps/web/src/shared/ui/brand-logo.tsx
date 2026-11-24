import { cn } from '../lib/utils'

/**
 * Логотип StudentHub: знак «SH» и надпись — одна картинка, а не иконка плюс текст.
 *
 * Надпись нарисована своей гарнитурой, поэтому это растр (public/brand, высота 192 px —
 * запас на 64 px при плотности 3x), а знак отдельно — вектор (BrandMark).
 *
 * Логотип сделан под тёмный фон: «Student» и «H» в нём белые и на светлом полотне
 * исчезают. Поэтому вариантов два, и тема выбирается классом `.dark` на <html>, а не
 * скриптом: оба <img> приходят в разметке, лишний скрыт `display: none`. Так логотип
 * верен с первой отрисовки, в том числе на заставке до гидратации. Скрытая картинка
 * из дерева доступности выпадает, и имя «StudentHub» произносится один раз.
 *
 * `mono` — белый вариант для брендовой синей заливки, на которой синяя «S» тонет.
 */
const LOGO_WIDTH = 825
const LOGO_HEIGHT = 192

export interface BrandLogoProps {
  /** Высота задаётся здесь (`h-7`), ширина следует пропорции. */
  className?: string
  tone?: 'auto' | 'mono'
  /** Пустой alt — когда рядом уже есть подпись или блок скрыт от читалки. */
  alt?: string
  /** Логотип — первое, что видно на экране (заставка): грузить без очереди. */
  priority?: boolean
}

export function BrandLogo({
  className,
  tone = 'auto',
  alt = 'StudentHub',
  priority,
}: BrandLogoProps) {
  const img = (src: string, visibility?: string) => (
    // Обычный <img>, а не next/image: картинка статичная и уже нужного размера.
    <img
      src={src}
      alt={alt}
      width={LOGO_WIDTH}
      height={LOGO_HEIGHT}
      draggable={false}
      decoding="async"
      fetchPriority={priority ? 'high' : undefined}
      className={cn('h-full w-auto max-w-none select-none', visibility)}
    />
  )

  return (
    <span className={cn('inline-flex h-7 shrink-0', className)}>
      {tone === 'mono' ? (
        img('/brand/logo-mono.png')
      ) : (
        <>
          {img('/brand/logo-on-light.png', 'dark:hidden')}
          {img('/brand/logo-on-dark.png', 'hidden dark:block')}
        </>
      )}
    </span>
  )
}

/** Только знак «SH» — там, где места под надпись нет. Вектор, по варианту на тему. */
export function BrandMark({ className }: { className?: string }) {
  return (
    <span className={cn('inline-flex size-6 shrink-0', className)} aria-hidden>
      <img
        src="/brand/mark-on-light.svg"
        alt=""
        draggable={false}
        className="size-full dark:hidden"
      />
      <img
        src="/brand/mark-on-dark.svg"
        alt=""
        draggable={false}
        className="hidden size-full dark:block"
      />
    </span>
  )
}
