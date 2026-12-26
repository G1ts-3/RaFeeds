import { clipIds, type Source } from '../data/db'
import { video } from '../domain/model'
/** Acak murni. Pembukanya saja yang dijaga agar berbeda dari kunjungan sebelumnya. */
export function shuffle(ids: string[], avoid?: string, random = Math.random) {
  const list = [...ids]
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    ;[list[i], list[j]] = [list[j], list[i]]
  }
  if (list.length > 1 && list[0] === avoid) list.push(list.shift()!)
  return list
}

/** Mengunduh lebih dulu awal video dan pratinjaunya, berurutan. */
export async function prepare(source: Source, ids: string[]) {
  if (!source.prefetch) return
  const posts = await Promise.all(ids.map((id) => source.db.get('posts', id)))
  if (source.signal.aborted) return
  posts.forEach((p, i) => p && video(p.assets[0]) && source.prefetch!(p.assets[0], !i))
}
const upcoming = new WeakMap<Source, Promise<string[]>>()
let opener: string | undefined
/** Urutan untuk kunjungan berikutnya dipilih lebih awal, jadi video pembukanya bisa disiapkan dulu. */
export function nextQueue(source: Source, take = false) {
  let job = upcoming.get(source)
  if (!job) {
    job = clipIds(source.db).then((ids) => {
      const order = shuffle(ids, opener)
      opener = order[0]
      return order
    })
    job.catch(() => upcoming.delete(source))
    upcoming.set(source, job)
  }
  if (take) upcoming.delete(source)
  // Arsip yang baru terisi tidak boleh tertahan antrean kosong.
  else void job.then((ids) => !ids.length && upcoming.delete(source)).catch(() => {})
  return job
}
