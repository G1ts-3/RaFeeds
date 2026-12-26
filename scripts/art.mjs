import { Buffer } from 'node:buffer'
import sharp from 'sharp'
import brand from '../src/app/brand.json' with { type: 'json' }
for (const [file, size, scale] of [
  ['app-192', 192, 1],
  ['app-512', 512, 1],
  ['maskable-512', 512, 0.78],
  ['apple-touch-icon', 180, 1],
]) {
  const svg = `<svg width="${size}" height="${size}" viewBox="0 0 32 32" xmlns="http://www.w3.org/2000/svg"><rect width="32" height="32" fill="${brand.base}"/><g transform="translate(16 16) scale(${scale}) translate(-12 -12)"><path d="${brand.mark}" stroke="white" stroke-width="2.6" stroke-linecap="round" fill="none"/><circle cx="12" cy="12" r="3.7" fill="${brand.accent}"/></g></svg>`
  await sharp(Buffer.from(svg))
    .png()
    .toFile('public/icons/' + file + '.png')
}
async function tile(idx, grid, cell, name, w, h) {
  const src = sharp('artwork/art' + idx + '.png')
  const { width, height } = await src.metadata()
  const left = Math.round((width * (cell % grid)) / grid) + 2,
    top = Math.round((height * Math.floor(cell / grid)) / grid) + 2
  await src
    .extract({ left, top, width: Math.floor(width / grid) - 5, height: Math.floor(height / grid) - 5 })
    .resize(w, h)
    .webp({ quality: 88 })
    .toFile('public/demo/' + name + '.webp')
}
for (const [i, [w, h]] of [
  [620, 620],
  [496, 620],
  [618, 412],
  [620, 620],
].entries())
  await tile(0, 2, i, 'demo_ig_' + (i + 1), w, h)
for (let i = 0; i < 6; i++) await tile(1, 3, i, 'avatar' + i, i === 0 ? 408 : 168, i === 0 ? 408 : 168)
await tile(1, 3, 6, 'demo_story_1', 360, 640)
await tile(2, 1, 0, 'demo_x_1', 1280, 720)
await tile(2, 1, 0, 'cover', 384, 412)
