import { wedding } from '../../config/wedding';
import { Flourish } from '../illustrations/Ornaments';
import { Logo } from '../ui/Logo';

export function Footer() {
  return (
    <footer className="footer">
      <Logo className="footer__logo" sizes="64px" />
      <Flourish tone="light" />
      <p>{wedding.texts.closing}</p>
    </footer>
  );
}
