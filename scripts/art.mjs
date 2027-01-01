import { Buffer } from 'node:buffer'
import sharp from 'sharp'
import brand from '../src/app/brand.json' with { type: 'json' }
for (const [file, size, box] of [
  ['app-192', 192, '-168 -168 336 336'],
  ['app-512', 512, '-168 -168 336 336'],
  ['maskable-512', 512, '-192 -192 384 384'],
  ['apple-touch-icon', 180, '-168 -168 336 336'],
]) {
  const svg = `<svg width="${size}" height="${size}" viewBox="${box}" xmlns="http://www.w3.org/2000/svg"><rect x="-192" y="-192" width="384" height="384" fill="${brand.base}"/><g fill="#FFFFFF"><path fill-rule="evenodd" d="${brand.mark}"/><circle r="61" fill="${brand.accent}"/></g></svg>`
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
