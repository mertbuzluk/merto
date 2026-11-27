// Uygulama simgelerini üretir (bağımlılık yok).  Çalıştırmak için: node tools/make-icons.js
// Çıktılar: icons/icon-192.png, icon-512.png, icon-maskable-512.png, apple-touch-icon.png
// Çizim, kenar yumuşatmalı "işaretli uzaklık fonksiyonları" (SDF) ile yapılır.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');

/* ---------- Şekiller (birim koordinatlar: 0..1) ---------- */
function sdRoundRect(x, y, cx, cy, hw, hh, r) {
  const qx = Math.abs(x - cx) - hw + r;
  const qy = Math.abs(y - cy) - hh + r;
  const ox = Math.max(qx, 0);
  const oy = Math.max(qy, 0);
  return Math.hypot(ox, oy) + Math.min(Math.max(qx, qy), 0) - r;
}
function sdSegment(x, y, ax, ay, bx, by, halfWidth) {
  const pax = x - ax, pay = y - ay, bax = bx - ax, bay = by - ay;
  const h = Math.max(0, Math.min(1, (pax * bax + pay * bay) / (bax * bax + bay * bay)));
  return Math.hypot(pax - bax * h, pay - bay * h) - halfWidth;
}

const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const ORANGE_TOP = hex('#ff7a3d');
const ORANGE_BOTTOM = hex('#e8551f');
const WHITE = hex('#ffffff');
const TINT = hex('#ffe2cf');
const DARK = hex('#2a2f38');
const ACCENT = hex('#f0662a');

/** Simgenin içeriği: beyaz hesap makinesi gövdesi, ekran, + − × = */
function content(x, y) {
  const T = 0.018; // çizgi kalınlığının yarısı
  return [
    [sdRoundRect(x, y, 0.5, 0.5, 0.27, 0.33, 0.07), WHITE],
    [sdRoundRect(x, y, 0.5, 0.29, 0.2, 0.065, 0.03), TINT],
    [sdSegment(x, y, 0.53, 0.29, 0.64, 0.29, 0.02), ACCENT],
    // +
    [Math.min(sdSegment(x, y, 0.35, 0.5, 0.45, 0.5, T), sdSegment(x, y, 0.4, 0.45, 0.4, 0.55, T)), DARK],
    // −
    [sdSegment(x, y, 0.55, 0.5, 0.65, 0.5, T), DARK],
    // ×
    [Math.min(sdSegment(x, y, 0.365, 0.665, 0.435, 0.735, T), sdSegment(x, y, 0.435, 0.665, 0.365, 0.735, T)), DARK],
    // =
    [Math.min(sdSegment(x, y, 0.55, 0.675, 0.65, 0.675, T), sdSegment(x, y, 0.55, 0.725, 0.65, 0.725, T)), ACCENT],
  ];
}

/**
 * @param size      piksel boyutu
 * @param rounded   true: köşeleri yuvarlak, dışı saydam ("any" simge)
 *                  false: tam dolu kare (maskable / Apple — işletim sistemi kendisi keser)
 * @param scale     içeriğin ölçeği (maskable için güvenli alana sığsın diye küçültülür)
 */
function render(size, rounded, scale) {
  const px = Buffer.alloc(size * size * 4);
  for (let j = 0; j < size; j++) {
    for (let i = 0; i < size; i++) {
      const x = (i + 0.5) / size;
      const y = (j + 0.5) / size;
      const cover = (d) => Math.max(0, Math.min(1, 0.5 - d * size)); // kenar yumuşatma

      // Arka plan: dikey turuncu geçiş
      let a = rounded ? cover(sdRoundRect(x, y, 0.5, 0.5, 0.5, 0.5, 0.225)) : 1;
      let c = ORANGE_TOP.map((v, k) => v + (ORANGE_BOTTOM[k] - v) * y);

      // İçerik katmanları (ölçeklenmiş koordinatlarda)
      const cx = 0.5 + (x - 0.5) / scale;
      const cy = 0.5 + (y - 0.5) / scale;
      for (const [d, col] of content(cx, cy)) {
        const k = cover(d * scale);
        if (k > 0) c = c.map((v, n) => v + (col[n] - v) * k);
      }

      const o = (j * size + i) * 4;
      px[o] = Math.round(c[0]);
      px[o + 1] = Math.round(c[1]);
      px[o + 2] = Math.round(c[2]);
      px[o + 3] = Math.round(a * 255);
    }
  }
  return encodePNG(size, size, px);
}

/* ---------- Minimal PNG kodlayıcı ---------- */
const CRC_TABLE = new Uint32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(buf) {
  let c = 0xffffffff;
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
function encodePNG(w, h, rgba) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8;  // bit derinliği
  ihdr[9] = 6;  // RGBA
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) {
    raw[y * (w * 4 + 1)] = 0; // filtre yok
    rgba.copy(raw, y * (w * 4 + 1) + 1, y * w * 4, (y + 1) * w * 4);
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

/* ---------- Üret ---------- */
const out = path.join(__dirname, '..', 'icons');
fs.mkdirSync(out, { recursive: true });
const files = {
  'icon-192.png': render(192, true, 1),
  'icon-512.png': render(512, true, 1),
  'icon-maskable-512.png': render(512, false, 0.82), // içerik %80 güvenli alanın içinde
  'apple-touch-icon.png': render(180, false, 0.9),
};
for (const [name, buf] of Object.entries(files)) {
  fs.writeFileSync(path.join(out, name), buf);
  console.log('  ' + name + '  ' + buf.length + ' bayt');
}
