import fs from 'fs';
import path from 'path';
import { Resvg } from '@resvg/resvg-js';

const root = process.cwd();
const brandingDir = path.join(root, 'client/src/assets/branding');
const publicDir = path.join(root, 'client/public');

function renderSvgToPng(svgPath, width) {
  const svg = fs.readFileSync(svgPath, 'utf8');
  const resvg = new Resvg(svg, {
    fitTo: { mode: 'width', value: width },
    background: 'rgba(0, 0, 0, 0)',
  });
  return resvg.render().asPng();
}

// Wrap a 32x32 PNG inside a standard ICO container
function pngToIco(pngBuffer) {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0); // reserved
  header.writeUInt16LE(1, 2); // type 1 = ICO
  header.writeUInt16LE(1, 4); // 1 image

  const entry = Buffer.alloc(16);
  entry.writeUInt8(32, 0); // width
  entry.writeUInt8(32, 1); // height
  entry.writeUInt8(0, 2); // color palette
  entry.writeUInt8(0, 3); // reserved
  entry.writeUInt16LE(1, 4); // color planes
  entry.writeUInt16LE(32, 6); // bits per pixel
  entry.writeUInt32LE(pngBuffer.length, 8); // size
  entry.writeUInt32LE(22, 12); // offset

  return Buffer.concat([header, entry, pngBuffer]);
}

fs.copyFileSync(
  path.join(brandingDir, 'unlimited-icon.svg'),
  path.join(publicDir, 'unlimited-icon.svg')
);

const logoPng = renderSvgToPng(path.join(brandingDir, 'unlimited-logo-white.svg'), 1080);
fs.writeFileSync(path.join(brandingDir, 'unlimited-logo.png'), logoPng);
fs.writeFileSync(path.join(publicDir, 'unlimited-logo.png'), logoPng);

const appleIconPng = renderSvgToPng(path.join(brandingDir, 'unlimited-app-icon.svg'), 180);
fs.writeFileSync(path.join(publicDir, 'apple-touch-icon.png'), appleIconPng);

const appIconPng = renderSvgToPng(path.join(brandingDir, 'unlimited-app-icon.svg'), 1024);
fs.writeFileSync(path.join(brandingDir, 'unlimited-app-icon.png'), appIconPng);

const fav32Png = renderSvgToPng(path.join(publicDir, 'favicon.svg'), 32);
fs.writeFileSync(path.join(publicDir, 'favicon.ico'), pngToIco(fav32Png));

console.log('[UNLIMITED] Generated transparent PNG & ICO brand assets.');
