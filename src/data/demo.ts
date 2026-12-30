import seed from './fixture.json'
import type { Channel, Kind, Platform, Post, Scope } from '../domain/model'
import { database, closeDB, replacePosts, type Source } from './db'

const names = ['Nara Kota', 'Bima', 'Nara Clip', 'Bima Foto', 'Nara', 'Sora Studio']
const handles = ['nara.kota', 'bima', 'nara.clip', 'bima.foto', 'nara_kota', 'sora_studio']
const durations: Record<string, number> = { C: 9, E: 7, F: 12, G: 48, H: 8 }
export function fixture(): Post[] {
  return seed.rows.map((row) => {
    const [id, platform, handle, kind, saved, ids, caption] = row as [
      string,
      Platform,
      string,
      Kind,
      string,
      string[],
      string,
    ]
    const index = handles.indexOf(handle)
    const channel: Channel = {
      id: 'c' + index,
      handle,
      name: names[index],
      platform,
      avatar: '/demo/avatar' + index + '.webp',
      count: 0,
      types: [],
    }
    const assets = ids.map((file, i) => {
      const duration = durations[id],
        stem = '/demo/' + file
      const ratio = id === 'A' ? [1, 4 / 5, 3 / 2, 1][i] : ['B', 'G'].includes(id) ? 16 / 9 : 9 / 16
      return {
        id: file,
        mime: duration ? 'video/mp4' : 'image/webp',
        version: '1',
        width: Math.round(ratio * 720),
        height: 720,
        duration,
        preview: stem + '.webp',
        local: stem + (duration ? '.mp4' : '.webp'),
      }
    })
    return { id, channel, kind, assets, saved, caption, source: 'demo' }
  })
}
export async function demo(epoch: number): Promise<Source> {
  const scope: Scope = { accountKey: 'demo', space: 'creator', sourceKey: 'fixture', epoch }
  const db = await database(scope)
  const abort = new AbortController()
  if ((await db.count('posts')) !== seed.rows.length) await replacePosts(db, fixture())
  return {
    scope,
    db,
    signal: abort.signal,
    name: 'Data contoh',
    sync: async () => ({ added: 0 }),
    fileName: async (a) => a.local?.split('/').pop() ?? 'rafeeds',
    open: async (a, signal, preview) => {
      abort.signal.throwIfAborted()
      signal.throwIfAborted()
      const src = preview ? a.preview : a.local
      if (!src?.startsWith('/demo/')) throw Error('Media demo tidak tersedia.')
      // Each packaged clip is small. A Blob gives WebView local seeking without a server.
      if (import.meta.env.MODE === 'android-demo' && src.endsWith('.mp4')) {
        const response = await fetch(src, { signal })
        if (!response.ok) throw Error('Klip demo tidak tersedia.')
        const blob = await response.blob()
        abort.signal.throwIfAborted()
        signal.throwIfAborted()
        const url = URL.createObjectURL(blob)
        return { src: url, dispose: () => URL.revokeObjectURL(url) }
      }
      return { src, dispose() {} }
    },
    close: async (erase) => {
      abort.abort()
      await closeDB(db, erase)
    },
  }
}
