// Generates solid PNG icons (no dependencies). Run: node scripts/make-icons.mjs
import { deflateSync } from 'node:zlib'
import { writeFileSync } from 'node:fs'

const crcTable = Array.from({ length: 256 }, (_, n) => {
  let c = n
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
  return c >>> 0
})
const crc = (buf) => {
  let c = 0xffffffff
  for (const b of buf) c = crcTable[(c ^ b) & 255] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}
const chunk = (type, data) => {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length)
  const td = Buffer.concat([Buffer.from(type), data])
  const c = Buffer.alloc(4); c.writeUInt32BE(crc(td))
  return Buffer.concat([len, td, c])
}
function png(size) {
  const raw = Buffer.alloc((size * 3 + 1) * size)
  const s = size / 512
  for (let y = 0; y < size; y++) {
    raw[y * (size * 3 + 1)] = 0
    for (let x = 0; x < size; x++) {
      const px = x / s, py = y / s
      const d = Math.hypot(px - 256, py - 268)
      const ring = d > 132 && d < 168
      const hand = px > 238 && px < 274 && py > 150 && py < 280
      const cap = px > 200 && px < 312 && py > 60 && py < 92
      const white = ring || hand || cap
      const o = y * (size * 3 + 1) + 1 + x * 3
      raw[o] = white ? 255 : 0xc6; raw[o + 1] = white ? 255 : 0x28; raw[o + 2] = white ? 255 : 0x28
    }
  }
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4); ihdr[8] = 8; ihdr[9] = 2
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))])
}
for (const n of [120, 192, 512]) writeFileSync(new URL(`../public/icon-${n}.png`, import.meta.url), png(n))
