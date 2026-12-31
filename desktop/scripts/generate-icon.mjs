import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ASSETS_DIR = path.resolve(__dirname, '..', 'assets');

// CRC32 table for PNG chunks
const CRC_TABLE = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) {
    c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  CRC_TABLE[n] = c >>> 0;
}

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makeChunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii');
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const crcInput = Buffer.concat([typeBuf, data]);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(crcInput), 0);
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

function encodePng(width, height, rgba) {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // color type RGBA
  ihdr[10] = 0; // compression
  ihdr[11] = 0; // filter
  ihdr[12] = 0; // interlace

  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    const rowStart = y * (stride + 1);
    raw[rowStart] = 0; // filter type None
    rgba.copy(raw, rowStart + 1, y * stride, (y + 1) * stride);
  }

  const compressed = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    signature,
    makeChunk('IHDR', ihdr),
    makeChunk('IDAT', compressed),
    makeChunk('IEND', Buffer.alloc(0))
  ]);
}

function encodeIco(frames) {
  // Standard ICO header + directory entries + PNG payloads
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0); // reserved
  header.writeUInt16LE(1, 2); // type 1 = icon
  header.writeUInt16LE(frames.length, 4);

  const dirSize = frames.length * 16;
  let offset = 6 + dirSize;
  const dirEntries = [];
  const payloads = [];

  for (const frame of frames) {
    const entry = Buffer.alloc(16);
    entry[0] = frame.size >= 256 ? 0 : frame.size;
    entry[1] = frame.size >= 256 ? 0 : frame.size;
    entry[2] = 0; // palette colors
    entry[3] = 0; // reserved
    entry.writeUInt16LE(1, 4); // planes
    entry.writeUInt16LE(32, 6); // bpp
    entry.writeUInt32LE(frame.png.length, 8);
    entry.writeUInt32LE(offset, 12);
    dirEntries.push(entry);
    payloads.push(frame.png);
    offset += frame.png.length;
  }

  return Buffer.concat([header, ...dirEntries, ...payloads]);
}

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function smoothstep(edge0, edge1, x) {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

function sdRoundedRect(px, py, cx, cy, hw, hh, r) {
  const dx = Math.abs(px - cx) - hw + r;
  const dy = Math.abs(py - cy) - hh + r;
  const outside = Math.hypot(Math.max(dx, 0), Math.max(dy, 0));
  const inside = Math.min(Math.max(dx, dy), 0);
  return outside + inside - r;
}

function sdSegment(px, py, ax, ay, bx, by) {
  const pax = px - ax;
  const pay = py - ay;
  const bax = bx - ax;
  const bay = by - ay;
  const denom = bax * bax + bay * bay;
  const h = denom === 0 ? 0 : clamp((pax * bax + pay * bay) / denom, 0, 1);
  return Math.hypot(pax - bax * h, pay - bay * h);
}

function blendPixel(buf, idx, r, g, b, a) {
  const srcA = clamp(a, 0, 1);
  if (srcA <= 0) return;
  const dstR = buf[idx];
  const dstG = buf[idx + 1];
  const dstB = buf[idx + 2];
  const dstA = buf[idx + 3] / 255;
  const outA = srcA + dstA * (1 - srcA);
  if (outA <= 0) return;
  buf[idx] = Math.round((r * srcA + dstR * dstA * (1 - srcA)) / outA);
  buf[idx + 1] = Math.round((g * srcA + dstG * dstA * (1 - srcA)) / outA);
  buf[idx + 2] = Math.round((b * srcA + dstB * dstA * (1 - srcA)) / outA);
  buf[idx + 3] = Math.round(outA * 255);
}

function renderKladdeIcon(size) {
  const buf = Buffer.alloc(size * size * 4);
  const scale = size / 256;
  const aa = 1.0 / scale; // anti-alias width in 256-space

  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      const x = (px + 0.5) / scale;
      const y = (py + 0.5) / scale;
      const idx = (py * size + px) * 4;

      // 1. Soft drop shadow beneath outer squircle
      const dShadow = sdRoundedRect(x, y - 5, 128, 128, 108, 108, 46);
      const shadowAlpha = (1 - smoothstep(-2, 16, dShadow)) * 0.24;
      blendPixel(buf, idx, 38, 28, 18, shadowAlpha);

      // 2. Warm parchment / espresso rounded square background
      const dBg = sdRoundedRect(x, y, 128, 124, 106, 106, 44);
      const bgAlpha = 1 - smoothstep(-aa, aa, dBg);
      if (bgAlpha > 0) {
        const grad = clamp((y - 18) / 212, 0, 1);
        const bgR = 54 - grad * 16;
        const bgG = 42 - grad * 14;
        const bgB = 32 - grad * 12;
        blendPixel(buf, idx, bgR, bgG, bgB, bgAlpha);

        // Subtle warm inner border highlight
        const innerRing = smoothstep(-2.8, -1.2, dBg) * (1 - smoothstep(-1.2, 0.2, dBg));
        blendPixel(buf, idx, 217, 178, 125, innerRing * 0.22 * bgAlpha);
      }

      // 3. Soft shadow under the book
      const dBookShadow = sdRoundedRect(x, y - 6, 128, 127, 68, 82, 12);
      const bookShadowA = (1 - smoothstep(-2, 14, dBookShadow)) * 0.35 * bgAlpha;
      blendPixel(buf, idx, 18, 12, 8, bookShadowA);

      // 4. Hardcover back edge (warm terracotta leather)
      const dCover = sdRoundedRect(x, y, 128, 124, 68, 82, 12);
      const coverA = 1 - smoothstep(-aa, aa, dCover);
      if (coverA > 0) {
        const cGrad = clamp((x - 60) / 136, 0, 1);
        blendPixel(buf, idx, 152 - cGrad * 24, 72 - cGrad * 14, 48 - cGrad * 10, coverA);
      }

      // 5. Cream paper block inset slightly from right/top/bottom
      const dPages = sdRoundedRect(x, y, 132, 124, 59, 75, 8);
      const pagesA = 1 - smoothstep(-aa, aa, dPages);
      if (pagesA > 0) {
        const pGrad = clamp((y - 49) / 150, 0, 1);
        const pR = 247 - pGrad * 12;
        const pG = 242 - pGrad * 14;
        const pB = 229 - pGrad * 16;
        blendPixel(buf, idx, pR, pG, pB, pagesA);

        // Subtle ruled writing lines
        const lineXs = x >= 94 && x <= 174;
        if (lineXs) {
          const lineYs = [86, 106, 126, 146, 166];
          for (const ly of lineYs) {
            const dl = Math.abs(y - ly);
            const la = (1 - smoothstep(0.6, 1.8, dl)) * 0.42;
            const maxX = ly === 166 ? 142 : 172;
            if (x <= maxX && la > 0) {
              blendPixel(buf, idx, 178, 156, 128, la * pagesA);
            }
          }
        }
      }

      // 6. Leather spine band on left side of book
      const dSpine = sdRoundedRect(x, y, 74, 124, 14, 82, 8);
      const spineA = (1 - smoothstep(-aa, aa, dSpine)) * coverA;
      if (spineA > 0) {
        const sGrad = clamp((x - 60) / 28, 0, 1);
        blendPixel(buf, idx, 122 + sGrad * 20, 54 + sGrad * 12, 34 + sGrad * 8, spineA);
      }

      // Spine crease line
      const dCrease = Math.abs(x - 88);
      if (y >= 46 && y <= 202) {
        const creaseA = (1 - smoothstep(0.4, 2.0, dCrease)) * 0.35;
        blendPixel(buf, idx, 58, 28, 18, creaseA);
      }

      // 7. Terracotta/gold bookmark ribbon at top right
      const dRibbon = sdRoundedRect(x, y, 166, 62, 7, 22, 1.5);
      const ribbonCut = y > 74 ? 10 - Math.abs(x - 166) * 1.15 - (84 - y) : -10;
      const dRibbonShape = Math.max(dRibbon, ribbonCut);
      const ribbonA = 1 - smoothstep(-aa, aa, dRibbonShape);
      if (ribbonA > 0) {
        blendPixel(buf, idx, 184, 93, 59, ribbonA);
      }

      // 8. Stylised gold fountain pen nib / quill diagonally across bottom-right
      const qAx = 198;
      const qAy = 66;
      const qBx = 122;
      const qBy = 158;
      const dFeatherShaft = sdSegment(x, y, qAx, qAy, qBx, qBy);

      // Feather vane envelope using projection along axis
      const vx = qBx - qAx;
      const vy = qBy - qAy;
      const vLen = Math.hypot(vx, vy);
      const ux = vx / vLen;
      const uy = vy / vLen;
      const nx = -uy;
      const ny = ux;
      const t = ((x - qAx) * ux + (y - qAy) * uy) / vLen;
      const perp = (x - qAx) * nx + (y - qAy) * ny;

      if (t >= -0.04 && t <= 0.86) {
        const tc = clamp(t / 0.86, 0, 1);
        const widthProfile = Math.sin(tc * Math.PI) * (1 - 0.18 * tc) * 18.5;
        const dFeather = Math.abs(perp) - widthProfile;
        // Soft quill shadow
        if (dFeather < 6) {
          const qsA = (1 - smoothstep(-2, 6, dFeather - 1)) * 0.22;
          blendPixel(buf, idx, 42, 26, 14, qsA);
        }
        const fA = 1 - smoothstep(-aa, aa, dFeather);
        if (fA > 0) {
          const shade = perp > 0 ? 0.88 : 1.04;
          blendPixel(
            buf,
            idx,
            clamp(218 * shade, 0, 255),
            clamp(162 * shade, 0, 255),
            clamp(88 * shade, 0, 255),
            fA
          );
        }
      }

      // Quill shaft & sharp nib tip
      const shaftA = 1 - smoothstep(1.1, 2.4, dFeatherShaft);
      if (shaftA > 0) {
        blendPixel(buf, idx, 96, 56, 30, shaftA * 0.9);
      }

      // Tiny dark nib point at end of quill
      const dNib = sdSegment(x, y, 122, 158, 114, 168);
      const nibA = 1 - smoothstep(0.9, 2.2, dNib);
      if (nibA > 0) {
        blendPixel(buf, idx, 44, 34, 24, nibA);
      }
    }
  }

  return buf;
}

fs.mkdirSync(ASSETS_DIR, { recursive: true });

// Generate high-res 256x256 PNG
const png256 = encodePng(256, 256, renderKladdeIcon(256));
fs.writeFileSync(path.join(ASSETS_DIR, 'icon.png'), png256);

// Generate multi-resolution Windows ICO (16, 32, 48, 64, 256)
const icoSizes = [16, 32, 48, 64, 256];
const icoFrames = icoSizes.map((size) => ({
  size,
  png: size === 256 ? png256 : encodePng(size, size, renderKladdeIcon(size))
}));
const icoBuf = encodeIco(icoFrames);
fs.writeFileSync(path.join(ASSETS_DIR, 'icon.ico'), icoBuf);

console.log(`Generated icon.png (${png256.length} bytes) and icon.ico (${icoBuf.length} bytes, sizes: ${icoSizes.join(', ')})`);
