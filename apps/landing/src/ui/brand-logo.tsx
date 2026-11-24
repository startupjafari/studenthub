/**
 * Логотип StudentHub: знак «SH» и надпись одной картинкой (public/brand, высота 192 px —
 * запас на 64 px при плотности 3x).
 *
 * Логотип сделан под тёмный фон: «Student» и «H» в нём белые. На светлой раскладке
 * сайта нужен второй вариант, и выбирает его <picture> по той же системной настройке,
 * что и тему (prefers-color-scheme): браузер скачивает ровно один файл, без скрипта.
 *
 * `onDark` — для поверхностей, тёмных в обеих темах (заставка).
 */
export function BrandLogo({
  className,
  tone = 'auto',
  alt = 'StudentHub',
}: {
  /** Высота задаётся здесь (`h-6`), ширина следует пропорции. */
  className?: string
  tone?: 'auto' | 'onDark'
  alt?: string
}) {
  return (
    <picture className={['inline-flex h-6 shrink-0', className].filter(Boolean).join(' ')}>
      {tone === 'auto' && (
        <source srcSet="/brand/logo-on-dark.png" media="(prefers-color-scheme: dark)" />
      )}
      <img
        src={tone === 'onDark' ? '/brand/logo-on-dark.png' : '/brand/logo-on-light.png'}
        alt={alt}
        width={825}
        height={192}
        draggable={false}
        decoding="async"
        className="h-full w-auto max-w-none select-none"
      />
    </picture>
  )
}
