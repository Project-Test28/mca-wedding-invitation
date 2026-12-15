import { wedding } from '../../config/wedding';
import { BASE } from '../../lib/env';

const SIZES = [160, 320, 480, 640];
const file = (width: number) => `${BASE}${wedding.images.logoDir}-${width}.webp`;
const srcSet = SIZES.map((width) => `${file(width)} ${width}w`).join(', ');

/** The real club logo (see scripts/process-logo.mjs). Intrinsic ratio 320 x 490. */
export function Logo({
  sizes,
  className = '',
  eager = false,
  alt = '',
}: {
  sizes: string;
  className?: string;
  eager?: boolean;
  alt?: string;
}) {
  return (
    <img
      className={className}
      srcSet={srcSet}
      sizes={sizes}
      src={file(320)}
      width={320}
      height={490}
      alt={alt}
      draggable={false}
      decoding="async"
      loading={eager ? 'eager' : 'lazy'}
      fetchPriority={eager ? 'high' : 'auto'}
    />
  );
}
