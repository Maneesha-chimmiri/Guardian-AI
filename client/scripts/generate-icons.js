// One-off icon generator - run manually with `node scripts/generate-icons.js`
// from client/. Produces the PWA manifest/apple-touch icons as real PNGs
// using only Node core modules (zlib for IDAT deflate, a hand-rolled CRC32
// for chunk checksums) - no canvas/image dependency, since apple-touch-icon
// requires a raster PNG (SVG isn't accepted there) and there's no existing
// logo asset anywhere in the repo to rasterize instead.
import fs from "fs";
import path from "path";
import zlib from "zlib";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const BG_COLOR = [37, 99, 235, 255]; // #2563EB brand blue
const FG_COLOR = [255, 255, 255, 255]; // white shield mark

function buildCrcTable() {
  const table = [];
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c;
  }
  return table;
}
const CRC_TABLE = buildCrcTable();

function crc32(buf) {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i += 1) {
    crc = CRC_TABLE[(crc ^ buf[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const typeBuf = Buffer.from(type, "ascii");
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

// Rounded-top shield tapering to a point at the bottom - simple coordinate
// math, no path/vector parsing needed.
function isInsideShield(x, y, size) {
  const margin = size * 0.14;
  const x0 = margin;
  const x1 = size - margin;
  const y0 = margin;
  const y1 = size - margin;
  if (x < x0 || x > x1 || y < y0 || y > y1) return false;

  const width = x1 - x0;
  const centerX = size / 2;
  const halfW = width / 2;
  const cornerR = width * 0.22;
  const taperStartY = y0 + (y1 - y0) * 0.55;

  if (y <= y0 + cornerR) {
    if (x < x0 + cornerR) {
      const dx = x - (x0 + cornerR);
      const dy = y - (y0 + cornerR);
      return dx * dx + dy * dy <= cornerR * cornerR;
    }
    if (x > x1 - cornerR) {
      const dx = x - (x1 - cornerR);
      const dy = y - (y0 + cornerR);
      return dx * dx + dy * dy <= cornerR * cornerR;
    }
    return true;
  }

  if (y <= taperStartY) return true;

  const t = (y - taperStartY) / (y1 - taperStartY);
  const currentHalfW = halfW * (1 - t);
  return Math.abs(x - centerX) <= currentHalfW;
}

function generatePixels(size) {
  const pixels = Buffer.alloc(size * size * 4);
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const idx = (y * size + x) * 4;
      const color = isInsideShield(x + 0.5, y + 0.5, size) ? FG_COLOR : BG_COLOR;
      pixels[idx] = color[0];
      pixels[idx + 1] = color[1];
      pixels[idx + 2] = color[2];
      pixels[idx + 3] = color[3];
    }
  }
  return pixels;
}

function encodePng(size) {
  const pixels = generatePixels(size);

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // color type: RGBA
  ihdr[10] = 0; // compression
  ihdr[11] = 0; // filter
  ihdr[12] = 0; // interlace

  const raw = Buffer.alloc(size * (1 + size * 4));
  let offset = 0;
  for (let y = 0; y < size; y += 1) {
    raw[offset] = 0; // filter type: None
    offset += 1;
    const rowStart = y * size * 4;
    pixels.copy(raw, offset, rowStart, rowStart + size * 4);
    offset += size * 4;
  }
  const idatData = zlib.deflateSync(raw);

  const signature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  return Buffer.concat([
    signature,
    pngChunk("IHDR", ihdr),
    pngChunk("IDAT", idatData),
    pngChunk("IEND", Buffer.alloc(0)),
  ]);
}

const outDir = path.join(__dirname, "..", "public");
const targets = [
  { size: 192, file: "icon-192.png" },
  { size: 512, file: "icon-512.png" },
  { size: 180, file: "apple-touch-icon.png" },
];

for (const { size, file } of targets) {
  const outPath = path.join(outDir, file);
  fs.writeFileSync(outPath, encodePng(size));
  console.log(`Wrote ${outPath} (${size}x${size})`);
}
