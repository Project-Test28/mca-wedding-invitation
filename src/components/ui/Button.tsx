import type { AnchorHTMLAttributes, ButtonHTMLAttributes, ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';

type Variant = 'primary' | 'outline' | 'quiet' | 'danger';
interface Common {
  variant?: Variant;
  icon?: LucideIcon;
  busy?: boolean;
  children: ReactNode;
}

const classes = (variant: Variant, extra?: string) => `button button--${variant}${extra ? ` ${extra}` : ''}`;
const Icon = ({ icon: Glyph }: { icon?: LucideIcon }) =>
  Glyph ? <Glyph size={20} strokeWidth={1.6} aria-hidden="true" /> : null;

export function Button({
  variant = 'primary',
  icon,
  busy,
  children,
  className,
  disabled,
  type = 'button',
  ...rest
}: Common & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type={type}
      className={classes(variant, className)}
      disabled={disabled || busy}
      aria-busy={busy || undefined}
      {...rest}
    >
      {busy ? <span className="spinner" aria-hidden="true" /> : <Icon icon={icon} />}
      <span>{children}</span>
    </button>
  );
}

/** External link dressed as a button; always opens safely in a new tab. */
export function LinkButton({
  variant = 'primary',
  icon,
  children,
  className,
  ...rest
}: Omit<Common, 'busy'> & AnchorHTMLAttributes<HTMLAnchorElement>) {
  return (
    <a className={classes(variant, className)} target="_blank" rel="noopener noreferrer" {...rest}>
      <Icon icon={icon} />
      <span>{children}</span>
    </a>
  );
}
