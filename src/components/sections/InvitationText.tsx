import { wedding } from '../../config/wedding';
import { Flourish } from '../illustrations/Ornaments';
import { Reveal } from '../ui/Section';

export function InvitationText() {
  return (
    <section className="letter" id="invitation" aria-label="نص الدعوة">
      <Reveal className="letter__card">
        <Flourish />
        <p className="letter__invitation">{wedding.texts.invitation}</p>
        <div className="letter__rule" aria-hidden="true" />
        <p className="letter__prayer">{wedding.texts.prayer}</p>
        <Flourish className="flourish--flipped" />
      </Reveal>
    </section>
  );
}
