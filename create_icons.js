// Generates icon16.png, icon48.png, icon128.png without any dependencies
// Uses raw PNG binary encoding (pure Node.js, no npm needed)
// Run: node create_icons.js

const fs = require("fs");
const path = require("path");
const zlib = require("zlib");

function createPNG(size) {
  // Draw a blue circle with a white bell emoji-style shape
  // We'll make a solid blue square with a white "M" (for Meet) — simple and clean

  const pixels = Buffer.alloc(size * size * 4); // RGBA

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;
      const cx = size / 2, cy = size / 2, r = size / 2;

      // Distance from center
      const dx = x - cx, dy = y - cy;
      const dist = Math.sqrt(dx * dx + dy * dy);

      if (dist <= r) {
        // Blue background circle
        pixels[idx]     = 26;   // R
        pixels[idx + 1] = 115;  // G
        pixels[idx + 2] = 232;  // B
        pixels[idx + 3] = 255;  // A

        // White bell shape: a rounded rectangle in center
        const bw = size * 0.45, bh = size * 0.45;
        const bx = cx - bw / 2, by = cy - bh / 2 - size * 0.03;

        // Bell top arc: upper half circle
        const bdx = x - cx, bdy = y - (cy - size * 0.07);
        const brad = size * 0.22;

        // Bell body
        if (
          x >= bx && x <= bx + bw &&
          y >= by + size * 0.12 && y <= by + bh
        ) {
          pixels[idx]     = 255;
          pixels[idx + 1] = 255;
          pixels[idx + 2] = 255;
          pixels[idx + 3] = 255;
        }

        // Bell top arc
        if (
          Math.sqrt(bdx * bdx + bdy * bdy) <= brad &&
          y <= cy - size * 0.07
        ) {
          pixels[idx]     = 255;
          pixels[idx + 1] = 255;
          pixels[idx + 2] = 255;
          pixels[idx + 3] = 255;
        }

        // Bell clapper (small circle at bottom center)
        const cdx = x - cx, cdy = y - (cy + bh / 2 - size * 0.01);
        if (Math.sqrt(cdx * cdx + cdy * cdy) <= size * 0.07) {
          pixels[idx]     = 255;
          pixels[idx + 1] = 255;
          pixels[idx + 2] = 255;
          pixels[idx + 3] = 255;
        }
      } else {
        // Transparent outside circle
        pixels[idx] = pixels[idx+1] = pixels[idx+2] = pixels[idx+3] = 0;
      }
    }
  }

  return encodePNG(size, size, pixels);
}

function encodePNG(width, height, rgba) {
  // PNG signature
  const sig = Buffer.from([137,80,78,71,13,10,26,10]);

  // IHDR chunk
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;  // bit depth
  ihdr[9] = 6;  // color type: RGBA
  ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;

  // Raw image data: filter byte (0) + row data
  const raw = Buffer.alloc(height * (1 + width * 4));
  for (let y = 0; y < height; y++) {
    raw[y * (1 + width * 4)] = 0; // filter type None
    rgba.copy(raw, y * (1 + width * 4) + 1, y * width * 4, (y + 1) * width * 4);
  }

  const compressed = zlib.deflateSync(raw);

  function chunk(type, data) {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length, 0);
    const typeB = Buffer.from(type, "ascii");
    const crcData = Buffer.concat([typeB, data]);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(crcData), 0);
    return Buffer.concat([len, typeB, data, crc]);
  }

  return Buffer.concat([
    sig,
    chunk("IHDR", ihdr),
    chunk("IDAT", compressed),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

// CRC32 table
const crcTable = (() => {
  const t = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
    t[i] = c;
  }
  return t;
})();

function crc32(buf) {
  let crc = 0xFFFFFFFF;
  for (const b of buf) crc = crcTable[(crc ^ b) & 0xFF] ^ (crc >>> 8);
  return (crc ^ 0xFFFFFFFF) >>> 0;
}

// Generate icons
const iconsDir = path.join(__dirname, "icons");
if (!fs.existsSync(iconsDir)) fs.mkdirSync(iconsDir);

for (const size of [16, 48, 128]) {
  const png = createPNG(size);
  const outPath = path.join(iconsDir, `icon${size}.png`);
  fs.writeFileSync(outPath, png);
  console.log(`Created ${outPath} (${png.length} bytes)`);
}
console.log("Done! Icons saved to icons/");
