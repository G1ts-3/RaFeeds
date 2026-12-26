import { chromium } from '@playwright/test'
import { createServer } from 'vite'
const vite = await createServer({ server: { port: 5197, strictPort: true } })
await vite.listen()
const browser = await chromium.launch()
try {
  const page = await browser.newPage()
  await page.goto('http://localhost:5197/')
  const results = await page.evaluate(async () => {
    const { database, replacePosts, page, closeDB } = await import('/src/data/db.ts')
    const { fixture } = await import('/src/data/demo.ts')
    const db = await database({ accountKey: 'simulation', space: 'creator', sourceKey: 'load', epoch: 1 })
    const base = fixture()[1]
    const channels = ['x', 'instagram', 'showroom', 'idn', 'tiktok']
    const rows = Array.from({ length: 50000 }, (_, i) => {
      const id = 'sim-' + String(i).padStart(5, '0'),
        key = 'channel' + (i % 200)
      return {
        ...base,
        id,
        saved: new Date(Date.UTC(2026, 11, 12) - Math.floor(i / 4) * 1000).toISOString(),
        caption: 'Arsip ' + id,
        channel: { ...base.channel, id: key, platform: channels[i % 5], handle: key, name: key },
        assets: [{ ...base.assets[0], id }],
      }
    })
    const t = performance.now()
    await replacePosts(db, rows)
    rows.length = 0
    const stored = performance.now(),
      ids = new Set()
    let cursor,
      full = 0,
      last = 0
    do {
      const result = await page(db, {}, cursor)
      for (const r of result.items) {
        if (ids.has(r.id)) throw Error('duplicate')
        ids.add(r.id)
      }
      last = result.items.length
      if (last === 18) full++
      cursor = result.next
    } while (cursor)
    const end = performance.now()
    const search = await page(db, { q: 'SIM-49999' })
    const result = {
      count: ids.size,
      channels: await db.count('channels'),
      full,
      last,
      writeMs: Math.round(stored - t),
      readMs: Math.round(end - stored),
      searchMs: Math.round(performance.now() - end),
      matches: search.items.length,
    }
    await closeDB(db, true)
    return result
  })
  console.log(results)
  if (
    results.count !== 50000 ||
    results.channels !== 200 ||
    results.full !== 2777 ||
    results.last !== 14 ||
    results.matches !== 1
  )
    throw Error('Traversal failed')
} finally {
  await browser.close()
  await vite.close()
}
