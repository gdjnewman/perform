// Generates PWA icons and iOS splash screens from scripts/icon.svg
import sharp from 'sharp';
import { readFileSync, mkdirSync } from 'node:fs';
const svg = readFileSync(new URL('./icon.svg', import.meta.url));
const out = new URL('../public/icons/', import.meta.url).pathname;
mkdirSync(out, { recursive: true });
const rounded = (s) => Buffer.from(svg.toString().replace('<rect width="512" height="512" fill="#0a0a0a"/>', `<rect width="512" height="512" rx="${s}" fill="#0a0a0a"/>`));
await sharp(rounded(0)).resize(512, 512).png().toFile(out + 'maskable-512.png');
await sharp(rounded(0)).resize(192, 192).png().toFile(out + 'maskable-192.png');
// "any" icons: content scaled to sit within safe area with rounded corners
for (const s of [192, 512]) await sharp(rounded(112)).resize(s, s).png().toFile(out + `icon-${s}.png`);
await sharp(rounded(0)).resize(180, 180).png().toFile(out + 'apple-touch-icon.png');
await sharp(rounded(112)).resize(64, 64).png().toFile(out + 'favicon-64.png');
// iOS splash screens (portrait) for common iPhones
const splash = [[1290, 2796], [1179, 2556], [1284, 2778], [1170, 2532], [1125, 2436], [1242, 2688], [828, 1792], [750, 1334], [1320, 2868], [1206, 2622]];
for (const [w, h] of splash) {
  const logo = await sharp(rounded(112)).resize(Math.round(w * 0.32)).png().toBuffer();
  await sharp({ create: { width: w, height: h, channels: 4, background: '#0a0a0a' } })
    .composite([{ input: logo, gravity: 'center' }]).png().toFile(out + `splash-${w}x${h}.png`);
}
console.log('icons done');
