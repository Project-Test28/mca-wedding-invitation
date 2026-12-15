import type { ReactNode } from 'react';
import { Corners, Flourish } from '../../components/illustrations/Ornaments';
import { Logo } from '../../components/ui/Logo';

/** Centred card shared by sign-in, set-password and the "not available" state. */
export function AdminCard({ title, children }: { title: string; children: ReactNode }) {
  return (
    <main className="admin-entry">
      <Corners tone="light" />
      <div className="admin-card">
        <Logo className="admin-card__logo" sizes="64px" eager />
        <h1>{title}</h1>
        <Flourish />
        {children}
      </div>
    </main>
  );
}
