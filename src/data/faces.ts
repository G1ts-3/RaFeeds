import type { Channel } from '../domain/model'
/** Foto profil publik yang sudah tersimpan di HP: nama → waktu pengambilan. */
export type Faces = Record<string, number>
export const faceKey = (c: Channel) => c.platform + '_' + c.handle.toLowerCase()
export const faceUrl = (c: Channel, version: number) =>
  '/faces/img?' + new URLSearchParams({ p: c.platform, h: c.handle, v: String(version) })
export async function savedFaces(signal: AbortSignal): Promise<Faces> {
  const res = await fetch('/faces/list', { signal })
  return res.ok ? await res.json() : {}
}
const sleep = (ms: number, signal: AbortSignal) =>
  new Promise<void>((done) => {
    const timer = setTimeout(done, ms)
    signal.addEventListener(
      'abort',
      () => {
        clearTimeout(timer)
        done()
      },
      { once: true },
    )
  })
/** Melengkapi foto satu per satu di latar. Tiap situs punya antrean dan jedanya sendiri. */
export async function collectFaces(
  channels: Channel[],
  signal: AbortSignal,
  found: (key: string, version: number) => void,
  gap = 2500,
) {
  const queues = new Map<string, Channel[]>()
  for (const c of [...channels].sort((a, b) => b.count - a.count))
    if (
      !c.guess &&
      (c.platform === 'youtube'
        ? /^@?[\p{L}\p{N}_. -]{1,64}$/u.test(c.handle) && !c.handle.includes('..')
        : ['x', 'tiktok', 'instagram', 'idn'].includes(c.platform) && /^[a-z0-9._]{1,64}$/i.test(c.handle))
    )
      queues.set(c.platform, [...(queues.get(c.platform) ?? []), c])
  await Promise.all(
    [...queues.values()].map(async (queue) => {
      let errors = 0
      while (queue.length && !signal.aborted) {
        // Tidak bekerja saat app disembunyikan atau offline.
        if (document.hidden || !navigator.onLine) {
          await sleep(5000, signal)
          continue
        }
        const c = queue[0]
        try {
          const res = await fetch('/faces/get?' + new URLSearchParams({ p: c.platform, h: c.handle }), {
            signal,
          })
          if (!res.ok) return
          const r = (await res.json()) as { status: string; key?: string; version?: number; wait?: number }
          if (r.status === 'limited') {
            await sleep((r.wait ?? 1800) * 1000, signal)
            continue
          }
          if (r.status === 'error' && ++errors > 3) return
          queue.shift()
          if (r.status === 'ok' && r.key && r.version) found(r.key, r.version)
          if (r.status !== 'fresh') await sleep(gap, signal)
        } catch {
          return
        }
      }
    }),
  )
}
