import { chromium } from '@playwright/test'
const browser = await chromium.launch()
const runs = []
try {
  for (let i = 0; i < 5; i++) {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 } })
    const page = await context.newPage()
    const cdp = await context.newCDPSession(page)
    await cdp.send('Network.enable')
    await cdp.send('Network.emulateNetworkConditions', {
      offline: false,
      latency: 80,
      downloadThroughput: 1250000,
      uploadThroughput: 1250000,
    })
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 })
    await page.addInitScript(() => sessionStorage.setItem('mode', 'demo'))
    await page.goto('http://localhost:4173/', { waitUntil: 'domcontentloaded' })
    await page
      .locator('[data-post=A] .picture img')
      .first()
      .evaluate((img) => img.decode())
    runs.push(await page.evaluate(() => Math.round(performance.now())))
    if (!i) {
      await page.evaluate(async () => {
        await navigator.serviceWorker.ready
      })
      console.log(
        await page.evaluate(async () => {
          const keys = await caches.keys(),
            resources = (await Promise.all(keys.map(async (key) => (await caches.open(key)).keys()))).flat()
          return {
            dom: document.querySelectorAll('*').length,
            articles: document.querySelectorAll('article').length,
            players: document.querySelectorAll('video').length,
            keys,
            precache: resources.length,
            privateOrMP4: resources.filter((r) => r.url.includes('googleapis') || r.url.includes('.mp4'))
              .length,
          }
        }),
      )
    }
    await context.close()
  }
  console.log({ runs, median: [...runs].sort((a, b) => a - b)[2], worst: Math.max(...runs) })
} finally {
  await browser.close()
}
