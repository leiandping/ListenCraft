import sharp from 'sharp'
import { writeFile } from 'node:fs/promises'
const svg = Buffer.from(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 36 36" width="256" height="256"><rect x="1" y="1" width="34" height="34" rx="10" fill="#6055de"/><path d="M7 16v4m5.5-9v14M18 7v22m5.5-17v12m5.5-8v4" stroke="white" stroke-width="3" stroke-linecap="round"/></svg>'
)
const sizes = [16, 24, 32, 48, 64, 128, 256]
const pngs = await Promise.all(sizes.map(size => sharp(svg).resize(size).png().toBuffer()))
const table = Buffer.alloc(6 + 16 * sizes.length)
table.writeUInt16LE(1, 2)
table.writeUInt16LE(sizes.length, 4)
let offset = table.length
for (const [i, png] of pngs.entries()) {
  const base = 6 + i * 16
  table[base] = table[base + 1] = sizes[i] % 256
  table.writeUInt16LE(1, base + 4)
  table.writeUInt16LE(32, base + 6)
  table.writeUInt32LE(png.length, base + 8)
  table.writeUInt32LE(offset, base + 12)
  offset += png.length
}
await writeFile('resources/icon.ico', Buffer.concat([table, ...pngs]))
