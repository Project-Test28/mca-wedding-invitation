import { Link2, MessageCircle, Share2 } from 'lucide-react';
import { whatsappLink, type ShareData } from '../../lib/share';
import { ButterflyMark } from '../illustrations/Ornaments';
import { Button, LinkButton } from '../ui/Button';
import { Reveal } from '../ui/Section';

export function Share({ data, onShare, onCopy }: { data: ShareData; onShare: () => void; onCopy: () => void }) {
  return (
    <section className="share" id="share" aria-labelledby="share-title">
      <Reveal className="share__inner">
        <ButterflyMark />
        <h2 id="share-title">شاركوا الفرحة</h2>
        <p>أرسلوا الدعوة إلى الأهل والأصدقاء.</p>
        <div className="share__actions">
          <Button icon={Share2} onClick={onShare}>
            مشاركة الدعوة
          </Button>
          <LinkButton icon={MessageCircle} variant="outline" href={whatsappLink(data)}>
            إرسال عبر واتساب
          </LinkButton>
          <Button icon={Link2} variant="outline" onClick={onCopy}>
            نسخ الرابط
          </Button>
        </div>
      </Reveal>
    </section>
  );
}
