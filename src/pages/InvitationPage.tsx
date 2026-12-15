import { startTransition, useCallback, useEffect, useRef, useState } from 'react';
import { Countdown } from '../components/sections/Countdown';
import { DateBlock } from '../components/sections/DateBlock';
import { Footer } from '../components/sections/Footer';
import { Guestbook } from '../components/sections/Guestbook';
import { Hero } from '../components/sections/Hero';
import { InvitationText } from '../components/sections/InvitationText';
import { Location } from '../components/sections/Location';
import { Share } from '../components/sections/Share';
import { Timeline } from '../components/sections/Timeline';
import { SplashScreen } from '../components/splash/SplashScreen';
import { Falling } from '../components/illustrations/Festive';
import { BottomBar } from '../components/ui/BottomBar';
import { Rails } from '../components/ui/Rails';
import { useToast } from '../components/ui/toast-context';
import { wedding } from '../config/wedding';
import { siteUrl, skipIntro } from '../lib/env';
import { useAway } from '../lib/hooks';
import { afterPaint } from '../lib/idle';
import { copyText, shareInvitation } from '../lib/share';

type Phase = 'closed' | 'opening' | 'open';

export function InvitationPage() {
  const notify = useToast();
  const [skipped] = useState(skipIntro);
  const [phase, setPhase] = useState<Phase>(skipped ? 'open' : 'closed');
  const [built, setBuilt] = useState(skipped);
  /** The decoration starts after the burst, which needs every frame for itself. */
  const [festive, setFestive] = useState(skipped);
  const away = useAway();
  const page = useRef<HTMLDivElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const shareData = { ...wedding.share, url: siteUrl() };

  // The opening screen appears first, alone; the invitation is then prepared behind it.
  useEffect(() => {
    if (!built) return afterPaint(() => startTransition(() => setBuilt(true)));
  }, [built]);

  useEffect(() => {
    document.documentElement.classList.toggle('is-locked', phase !== 'open');
    return () => document.documentElement.classList.remove('is-locked');
  }, [phase]);

  const onReveal = useCallback((clipPath: string | null) => {
    if (page.current) page.current.style.clipPath = clipPath ?? '';
  }, []);
  const onOpening = useCallback(() => {
    setBuilt(true);
    setPhase('opening');
  }, []);
  const onOpened = useCallback(() => setPhase('open'), []);
  const onSettled = useCallback(() => setFestive(true), []);

  useEffect(() => {
    const title = heading.current;
    if (phase !== 'open' || skipped || !title) return;
    title.getBoundingClientRect(); // Safari refuses focus until styles are recalculated; offsetWidth is not enough
    title.focus({ preventScroll: true });
  }, [phase, skipped]);

  const copyLink = async () => {
    if (await copyText(shareData.url)) notify('تم نسخ رابط الدعوة');
    else notify('تعذّر نسخ الرابط. انسخه من شريط العنوان.', 'error');
  };
  const share = async () => {
    const outcome = await shareInvitation(shareData);
    if (outcome === 'copied') notify('تم نسخ رابط الدعوة');
    if (outcome === 'failed') notify('تعذّرت المشاركة. انسخ الرابط من شريط العنوان.', 'error');
  };

  return (
    <>
      <div
        ref={page}
        className={`invite ${away ? 'is-away' : ''}`}
        data-phase={phase}
        data-festive={festive || undefined}
        data-intro={skipped ? 'skipped' : 'played'}
        data-paper={wedding.images.paperTexture || undefined}
        inert={phase !== 'open'}
      >
        {built && (
          <>
            <main>
              <Hero headingRef={heading} />
              <div className="opening">
                <InvitationText />
                <DateBlock />
              </div>
              <Countdown />
              <Timeline />
              <Location />
              <Guestbook />
              <Share data={shareData} onShare={share} onCopy={copyLink} />
            </main>
            <Footer />
            {festive && <Falling />}
            <Rails />
          </>
        )}
      </div>
      {phase === 'open' && <BottomBar onShare={share} />}
      {phase !== 'open' && (
        <SplashScreen onOpening={onOpening} onReveal={onReveal} onOpened={onOpened} onSettled={onSettled} />
      )}
    </>
  );
}
