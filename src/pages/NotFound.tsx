import { Corners, Flourish } from '../components/illustrations/Ornaments';
import { Logo } from '../components/ui/Logo';
import { BASE } from '../lib/env';

export function NotFound() {
  return (
    <main className="plain-page">
      <Corners tone="dark" />
      <div className="plain-page__card">
        <Logo className="plain-page__logo" sizes="72px" eager />
        <h1>هذه الصفحة غير موجودة</h1>
        <Flourish />
        <p>ربما كُتب الرابط بشكل غير صحيح.</p>
        <a className="button button--primary" href={BASE}>
          <span>الذهاب إلى الدعوة</span>
        </a>
      </div>
    </main>
  );
}
