import { Copy, MapPin, Navigation } from 'lucide-react';
import { useState } from 'react';
import { useSeen } from '../../lib/hooks';
import { coordinates, isIOS, mapLinks } from '../../lib/maps';
import { copyText } from '../../lib/share';
import { LinkButton } from '../ui/Button';
import { Reveal, SectionTitle } from '../ui/Section';
import { useToast } from '../ui/toast-context';

export function Location() {
  const notify = useToast();
  const [mapRef, near] = useSeen<HTMLDivElement>('500px 0px');
  const [loaded, setLoaded] = useState(false);

  const copy = async () => {
    if (await copyText(coordinates)) notify('تم نسخ الإحداثيات');
    else notify('تعذّر النسخ. انسخ الإحداثيات يدويًا من البطاقة.', 'error');
  };

  return (
    <section className="location" id="location" aria-labelledby="location-title">
      <SectionTitle id="location-title">مكان الحفل</SectionTitle>
      <Reveal className="location__card">
        <div className="location__map" ref={mapRef}>
          <div className="location__placeholder" aria-hidden="true" data-hidden={loaded || undefined}>
            <MapPin size={34} strokeWidth={1.3} />
            <span>جارٍ تحميل الخريطة</span>
          </div>
          {near && (
            <iframe
              title="خريطة موقع الحفل"
              src={mapLinks.embed}
              referrerPolicy="no-referrer-when-downgrade"
              allowFullScreen
              onLoad={() => setLoaded(true)}
            />
          )}
        </div>
        <div className="location__info">
          <h3>الموقع على الخريطة</h3>
          <p className="location__coordinates">
            <bdi dir="ltr">{coordinates}</bdi>
            <button type="button" className="text-button" onClick={copy}>
              <Copy size={17} strokeWidth={1.6} aria-hidden="true" />
              نسخ الإحداثيات
            </button>
          </p>
          <div className="location__actions">
            <LinkButton href={mapLinks.directions} icon={Navigation}>
              الحصول على الاتجاهات
            </LinkButton>
            <LinkButton href={mapLinks.original} icon={MapPin} variant="outline">
              عرض الموقع على Google Maps
            </LinkButton>
          </div>
          {isIOS() && (
            <a className="text-button location__apple" href={mapLinks.apple} target="_blank" rel="noopener noreferrer">
              فتح في خرائط Apple
            </a>
          )}
        </div>
      </Reveal>
    </section>
  );
}
