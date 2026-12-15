/** Generates the tiny repeating paper grain (src/assets/paper.png, < 10 KB). Usage: node scripts/make-paper-texture.mjs */
import { stat } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

const size = 128;
let seed = 24122026;
const random = () => {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return seed / 2 ** 32;
};
const pixels = Buffer.alloc(size * size * 4);
for (let i = 0; i < size * size; i++) {
  const level = Math.floor(random() * 4); // four levels keep the PNG small
  pixels.set([110, 84, 40, level * 5], i * 4);
}
const out = path.resolve(import.meta.dirname, '../src/assets/paper.png');
await sharp(pixels, { raw: { width: size, height: size, channels: 4 } })
  .png({ palette: true, colours: 4, compressionLevel: 9 })
  .toFile(out);
console.log(`paper.png ${((await stat(out)).size / 1024).toFixed(1)} KB`);
