import fs from 'fs';
import path from 'path';
import zlib from 'zlib';

// Pure Node.js PNG encoder (RGBA8)
function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) {
      c = (c >>> 1) ^ (c & 1 ? 0xedb88320 : 0);
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii');
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const crcBuf = Buffer.alloc(4);
  const combined = Buffer.concat([typeBuf, data]);
  crcBuf.writeUInt32BE(crc32(combined), 0);
  return Buffer.concat([lenBuf, combined, crcBuf]);
}

function encodePng(width, height, rgba) {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    const rowStart = y * (stride + 1);
    raw[rowStart] = 0; // filter None
    rgba.copy(raw, rowStart + 1, y * stride, y * stride + stride);
  }
  const compressed = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    signature,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', compressed),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

// Signed distance / geometry helpers in 64x64 JST emblem coordinates
function inRoundedRect(x, y, x0, y0, x1, y1, rTL, rTR, rBR, rBL) {
  if (x < x0 || x > x1 || y < y0 || y > y1) return false;
  if (rTL > 0 && x < x0 + rTL && y < y0 + rTL) {
    return (x - (x0 + rTL)) ** 2 + (y - (y0 + rTL)) ** 2 <= rTL * rTL;
  }
  if (rTR > 0 && x > x1 - rTR && y < y0 + rTR) {
    return (x - (x1 - rTR)) ** 2 + (y - (y0 + rTR)) ** 2 <= rTR * rTR;
  }
  if (rBR > 0 && x > x1 - rBR && y > y1 - rBR) {
    return (x - (x1 - rBR)) ** 2 + (y - (y1 - rBR)) ** 2 <= rBR * rBR;
  }
  if (rBL > 0 && x < x0 + rBL && y > y1 - rBL) {
    return (x - (x0 + rBL)) ** 2 + (y - (y1 - rBL)) ** 2 <= rBL * rBL;
  }
  return true;
}

function distSegment(px, py, ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) return Math.hypot(px - ax, py - ay);
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / lenSq));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

function inJStroke(x, y) {
  const halfW = 1.55; // strokeWidth=3
  // Vertical line (25, 22) -> (25, 37)
  if (distSegment(x, y, 25, 22, 25, 37) <= halfW) return true;
  // Horizontal tip (19, 42) -> (20, 42)
  if (distSegment(x, y, 19, 42, 20, 42) <= halfW) return true;
  // Quarter arc centered at (20, 37), radius 5, bottom-right quadrant (x >= 20, y >= 37)
  if (x >= 20 && y >= 37) {
    const r = Math.hypot(x - 20, y - 37);
    if (Math.abs(r - 5) <= halfW) return true;
  }
  return false;
}

function inBookmarkRibbon(x, y) {
  if (x < 38 || x > 44 || y < 14 || y > 29) return false;
  // Bottom V-notch: (38,29) -> (41,26.5) -> (44,29)
  const notchY = yFromNotch(x);
  return y <= notchY;
}

function yFromNotch(x) {
  if (x <= 41) {
    // linear from (38, 29) to (41, 26.5)
    return 29 - ((x - 38) / 3) * 2.5;
  }
  // linear from (41, 26.5) to (44, 29)
  return 26.5 + ((x - 41) / 3) * 2.5;
}

function sampleBookEmblem(vx, vy) {
  // Left page: M16 18 C16 15.79 17.79 14 20 14 H30 V50 H20 C17.79 50 16 48.21 16 46 V18 Z
  if (inRoundedRect(vx, vy, 16, 14, 30, 50, 4, 0, 0, 4)) {
    if (inJStroke(vx, vy)) return [255, 255, 255, 255];
    return [39, 39, 42, 255]; // #27272A
  }
  // Right page: M34 14 H44 C46.21 14 48 15.79 48 18 V46 C48 48.21 46.21 50 44 50 H34 V14 Z
  if (inRoundedRect(vx, vy, 34, 14, 48, 50, 0, 4, 4, 0)) {
    if (inBookmarkRibbon(vx, vy)) return [255, 255, 255, 255];
    return [225, 29, 72, 255]; // #E11D48
  }
  return null;
}

function samplePixel(vx, vy, mode) {
  if (mode === 'foreground') {
    // Map [0..64] canvas with book centered inside Android adaptive safe zone
    // Scale emblem from [14..50] to fit cleanly inside safe zone (~58% of canvas)
    const cx = 32;
    const cy = 32;
    const scale = 0.88;
    const ex = cx + (vx - cx) / scale;
    const ey = cy + (vy - cy) / scale;
    return sampleBookEmblem(ex, ey) || [0, 0, 0, 0];
  }

  if (mode === 'round') {
    const d = Math.hypot(vx - 32, vy - 32);
    if (d > 30) return [0, 0, 0, 0];
    const emb = sampleBookEmblem(vx, vy);
    if (emb) return emb;
    if (d > 28) return [46, 46, 54, 255]; // subtle ring stroke
    return [20, 20, 26, 255]; // #14141A
  }

  if (mode === 'fullbleed') {
    const emb = sampleBookEmblem(vx, vy);
    if (emb) return emb;
    return [20, 20, 26, 255]; // #14141A
  }

  // 'card' (rounded square icon matching public/icon.svg)
  if (!inRoundedRect(vx, vy, 3, 3, 61, 61, 16, 16, 16, 16)) {
    return [0, 0, 0, 0];
  }
  const emb = sampleBookEmblem(vx, vy);
  if (emb) return emb;
  if (!inRoundedRect(vx, vy, 5, 5, 59, 59, 14, 14, 14, 14)) {
    return [46, 46, 54, 255]; // #2E2E36 border
  }
  return [20, 20, 26, 255]; // #14141A
}

function renderIconPng(size, mode, splashSize = null) {
  const w = splashSize ? splashSize.width : size;
  const h = splashSize ? splashSize.height : size;
  const out = Buffer.alloc(w * h * 4);
  const ss = 3; // 3x3 supersampling

  for (let py = 0; py < h; py++) {
    for (let px = 0; px < w; px++) {
      let rSum = 0;
      let gSum = 0;
      let bSum = 0;
      let aSum = 0;

      for (let sy = 0; sy < ss; sy++) {
        for (let sx = 0; sx < ss; sx++) {
          const fx = px + (sx + 0.5) / ss;
          const fy = py + (sy + 0.5) / ss;

          let rgba;
          if (splashSize) {
            const box = Math.min(w, h) * 0.28;
            const ox = (w - box) / 2;
            const oy = (h - box) / 2;
            const vx = ((fx - ox) / box) * 64;
            const vy = ((fy - oy) / box) * 64;
            if (vx >= 0 && vx <= 64 && vy >= 0 && vy <= 64) {
              const fg = samplePixel(vx, vy, 'card');
              if (fg[3] > 0) {
                rgba = fg;
              } else {
                rgba = [11, 11, 15, 255]; // #0B0B0F
              }
            } else {
              rgba = [11, 11, 15, 255];
            }
          } else {
            const vx = (fx / w) * 64;
            const vy = (fy / h) * 64;
            rgba = samplePixel(vx, vy, mode);
          }

          const alpha = rgba[3] / 255;
          rSum += rgba[0] * alpha;
          gSum += rgba[1] * alpha;
          bSum += rgba[2] * alpha;
          aSum += alpha;
        }
      }

      const samples = ss * ss;
      const idx = (py * w + px) * 4;
      const avgA = aSum / samples;
      if (avgA > 0) {
        out[idx] = Math.min(255, Math.round(rSum / aSum));
        out[idx + 1] = Math.min(255, Math.round(gSum / aSum));
        out[idx + 2] = Math.min(255, Math.round(bSum / aSum));
        out[idx + 3] = Math.min(255, Math.round(avgA * 255));
      }
    }
  }
  return encodePng(w, h, out);
}

function writeFileEnsureDir(filePath, buf) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, buf);
}

// 1. Always generate Web / PWA PNG icons in public/
const rootDir = process.cwd();
const publicDir = path.join(rootDir, 'public');
writeFileEnsureDir(path.join(publicDir, 'icon-192.png'), renderIconPng(192, 'card'));
writeFileEnsureDir(path.join(publicDir, 'icon-512.png'), renderIconPng(512, 'card'));
writeFileEnsureDir(path.join(publicDir, 'apple-touch-icon.png'), renderIconPng(180, 'fullbleed'));
console.log('Generated web/PWA JST Readers PNG icons in public/');

// 2. If Capacitor Android res/ directory exists, overwrite all launcher & splash assets with JST branding
const androidResDir = path.join(rootDir, 'android', 'app', 'src', 'main', 'res');
if (fs.existsSync(androidResDir)) {
  const densities = [
    { dir: 'mipmap-mdpi', launcher: 48, foreground: 108 },
    { dir: 'mipmap-hdpi', launcher: 72, foreground: 162 },
    { dir: 'mipmap-xhdpi', launcher: 96, foreground: 216 },
    { dir: 'mipmap-xxhdpi', launcher: 144, foreground: 324 },
    { dir: 'mipmap-xxxhdpi', launcher: 192, foreground: 432 },
  ];

  for (const d of densities) {
    const targetDir = path.join(androidResDir, d.dir);
    writeFileEnsureDir(path.join(targetDir, 'ic_launcher.png'), renderIconPng(d.launcher, 'card'));
    writeFileEnsureDir(
      path.join(targetDir, 'ic_launcher_round.png'),
      renderIconPng(d.launcher, 'round')
    );
    writeFileEnsureDir(
      path.join(targetDir, 'ic_launcher_foreground.png'),
      renderIconPng(d.foreground, 'foreground')
    );
  }

  // Adaptive icon background color -> JST dark surface #14141A
  const bgValuesPath = path.join(androidResDir, 'values', 'ic_launcher_background.xml');
  writeFileEnsureDir(
    bgValuesPath,
    Buffer.from(
      '<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">#14141A</color>\n</resources>\n',
      'utf8'
    )
  );

  // Also replace Capacitor default splash.png across drawable folders with dark JST splash
  const splashBuf = renderIconPng(0, 'card', { width: 1080, height: 1920 });
  const drawableEntries = fs.readdirSync(androidResDir).filter((n) => n.startsWith('drawable'));
  for (const folder of drawableEntries) {
    const sp = path.join(androidResDir, folder, 'splash.png');
    if (fs.existsSync(sp) || folder === 'drawable') {
      writeFileEnsureDir(sp, splashBuf);
    }
  }
  console.log('Replaced Android APK launcher icons and splash screens with JST branding!');
}
