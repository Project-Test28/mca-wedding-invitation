/** The link preview picture, drawn with the site's own fonts, logo, ornaments and texts. See generate-og.mjs. */
import { createRoot } from 'react-dom/client';
import { Corners, Flourish, OrnamentDefs } from '../../src/components/illustrations/Ornaments';
import { wedding } from '../../src/config/wedding';
import { getDateParts } from '../../src/lib/dates';
import '../../src/styles/fonts.css';
import '../../src/styles/tokens.css';
import '../../src/styles/base.css';
import '../../src/styles/ui.css';
import './card.css';

const { weekday, day, month, year } = getDateParts();

createRoot(document.getElementById('og') as HTMLElement).render(
  <div className="og">
    <OrnamentDefs />
    <div className="og__frame" />
    <Corners tone="light" />
    <img src={`${import.meta.env.BASE_URL}${wedding.images.logoDir}-320.webp`} alt="" />
    <p className="og__label">{wedding.texts.heroLabel}</p>
    <p className="og__groom">{wedding.groomName}</p>
    <Flourish center="heart" tone="light" />
    <p className="og__bride">{wedding.brideDisplay}</p>
    <p className="og__date">
      {weekday} {day} {month} {year}
    </p>
  </div>,
);
