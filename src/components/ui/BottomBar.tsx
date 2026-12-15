import { CalendarHeart, MapPin, MessageSquareHeart, Share2 } from 'lucide-react';

const links = [
  { href: '#program', label: 'البرنامج', icon: CalendarHeart },
  { href: '#location', label: 'الموقع', icon: MapPin },
  { href: '#guestbook', label: 'التهاني', icon: MessageSquareHeart },
];

export function BottomBar({ onShare }: { onShare: () => void }) {
  return (
    <nav className="bottom-bar" aria-label="التنقل السريع">
      {links.map(({ href, label, icon: Icon }) => (
        <a key={href} href={href}>
          <Icon size={22} strokeWidth={1.5} aria-hidden="true" />
          <span>{label}</span>
        </a>
      ))}
      <button type="button" onClick={onShare}>
        <Share2 size={22} strokeWidth={1.5} aria-hidden="true" />
        <span>مشاركة</span>
      </button>
    </nav>
  );
}
