import { wedding } from '../config/wedding';

const { lat, lng, mapsUrl } = wedding.venue;
const point = `${lat},${lng}`;

export const coordinates = `${lat}, ${lng}`;
export const mapLinks = {
  original: mapsUrl,
  embed: `https://maps.google.com/maps?q=${point}&z=16&output=embed`,
  directions: `https://www.google.com/maps/dir/?api=1&destination=${point}`,
  apple: `https://maps.apple.com/?ll=${point}&q=${point}`,
};

export const isIOS = () =>
  /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
