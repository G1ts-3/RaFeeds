import {
  folder,
  isSidecar,
  media,
  parseMetadata,
  readable,
  validId,
  type FileRow,
  type NodeRow,
} from '../domain/importer'
import { allNodes, type DB } from '../data/db'
export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message)
  }
}
export interface Reader {
  start: () => Promise<string>
  file: (id: string) => Promise<FileRow>
  list: (
    parent?: string,
    page?: string,
  ) => Promise<{ files: FileRow[]; nextPageToken?: string; incompleteSearch?: boolean }>
  changes: (cursor: string) => Promise<{
    changes: { fileId: string; removed?: boolean; file?: FileRow }[]
    nextPageToken?: string
    newStartPageToken?: string
  }>
  metadata: (file: FileRow) => Promise<string>
}
type Job = { root: string; parent?: string; page?: string; restart?: boolean }
type Checkpoint = {
  fingerprint: string
  cursor: string
  queue: Job[]
  seen: string[]
  limited: boolean
  generation: string
}
const allowed = (r: FileRow) =>
  validId.test(r.id) &&
  !r.trashed &&
  !r.driveId &&
  (r.mimeType === folder ||
    media.test(r.mimeType) ||
    (isSidecar(r.name) && r.mimeType === 'application/json'))
/** Folder yang sama dan masih di tempat yang sama. */
const settled = (a: FileRow, b: FileRow) =>
  a.id === b.id &&
  a.mimeType === folder &&
  b.mimeType === folder &&
  allowed(b) &&
  JSON.stringify([...(a.parents ?? [])].sort()) === JSON.stringify([...(b.parents ?? [])].sort())
export async function scan(
  db: DB,
  api: Reader,
  roots: string[],
  signal: AbortSignal,
  progress: (n: number) => void,
  rebuild = false,
  snapshot?: { cursor?: string; rows: ReadonlyMap<string, NodeRow> },
) {
  const fingerprint = JSON.stringify([...new Set(roots)].sort())
  const saved = (await db.get('sync', 'complete')) as
    { fingerprint: string; cursor: string; limited: boolean; retryAt?: number } | undefined
  const resume = (await db.get('sync', 'pending')) as Checkpoint | undefined
  const selected = new Set(roots)
  async function delta(cursor: string, rows: ReadonlyMap<string, NodeRow>) {
    let dirty = false,
      structural = false
    const patch = new Map<string, FileRow | null>()
    const seen = new Set<string>()
    while (!seen.has(cursor)) {
      signal.throwIfAborted()
      seen.add(cursor)
      const response = await api.changes(cursor)
      for (const c of response.changes) {
        const previous = rows.get(c.fileId),
          file = c.file
        if (
          previous &&
          file?.version &&
          previous.version &&
          /^\d+$/.test(file.version) &&
          /^\d+$/.test(previous.version) &&
          BigInt(file.version) < BigInt(previous.version)
        )
          continue
        if (
          previous ||
          selected.has(c.fileId) ||
          file?.parents?.some((id) => rows.get(id)?.mimeType === folder)
        ) {
          dirty = true
          patch.set(c.fileId, c.removed || !file ? null : file)
          // Folder baru, pindah atau hilang bisa membawa banyak file, jadi pohonnya dibaca ulang.
          // Folder yang hanya dibuka atau diisi tetap di tempatnya, isinya tercatat sendiri-sendiri.
          if (
            (selected.has(c.fileId) || [previous?.mimeType, file?.mimeType].includes(folder)) &&
            !(previous && file && !c.removed && settled(previous, file))
          )
            structural = true
        }
      }
      if (response.nextPageToken) cursor = response.nextPageToken
      else if (response.newStartPageToken)
        return { dirty, structural, patch, cursor: response.newStartPageToken }
      else break
    }
    // Penanda yang hilang atau berulang dipulihkan seperti penanda kedaluwarsa dari Drive.
    throw new ApiError(410, 'Penanda perubahan tidak valid.')
  }
  /** Memperbarui file yang berubah saja. False berarti hasilnya tidak pasti dan perlu pemindaian penuh. */
  async function merge(patch: Map<string, FileRow | null>, rows: Map<string, NodeRow>) {
    for (const [id, file] of patch) {
      const previous = rows.get(id)
      if (file && previous && settled(previous, file)) {
        rows.set(id, { ...file, roots: previous.roots })
        continue
      }
      const parents = (file?.parents ?? []).map((p) => rows.get(p)).filter((p) => p?.mimeType === folder)
      if (!file || file.id !== id || !allowed(file) || !parents.length) {
        rows.delete(id)
        continue
      }
      if (!readable(file)) return false
      const node: NodeRow = { ...file, roots: [...new Set(parents.flatMap((p) => p!.roots))].sort() }
      if (isSidecar(file.name))
        try {
          node.metadata = parseMetadata(await api.metadata(file))
        } catch (e) {
          if (e instanceof ApiError && e.status === 401) throw e
          return false
        }
      rows.set(id, node)
    }
    return true
  }
  async function apply(patch: Map<string, FileRow | null>, rows: Map<string, NodeRow>, cursor: string) {
    if (!(await merge(patch, rows))) return
    signal.throwIfAborted()
    const tx = db.transaction(['sync', 'nodes'], 'readwrite')
    for (const id of patch.keys()) {
      const node = rows.get(id)
      if (node) void tx.objectStore('nodes').put(node, id)
      else void tx.objectStore('nodes').delete(id)
    }
    void tx.objectStore('sync').put({ ...saved, cursor }, 'complete')
    void tx.objectStore('sync').delete('built')
    await tx.done
    return { nodes: [...rows.values()], cursor, limited: !!saved?.limited, unchanged: false as const }
  }
  // Selama menunggu izin diperiksa ulang, tetap ikuti perubahan pada file yang bisa dibaca.
  if (
    !rebuild &&
    !resume &&
    saved?.fingerprint === fingerprint &&
    saved.cursor &&
    (!saved.limited || (saved.retryAt ?? 0) > Date.now())
  ) {
    // Pakai indeks sesi ini hanya bila sesuai dengan checkpoint yang tersimpan.
    const current =
      snapshot?.cursor && snapshot.cursor === saved.cursor
        ? snapshot.rows
        : new Map(((await allNodes(db)) as NodeRow[]).map((n) => [n.id, n]))
    try {
      const change = await delta(saved.cursor, current)
      if (!change.dirty) {
        signal.throwIfAborted()
        if (change.cursor !== saved.cursor)
          await db.put('sync', { ...saved, cursor: change.cursor }, 'complete')
        return {
          get nodes() {
            return [...current.values()]
          },
          cursor: change.cursor,
          limited: saved.limited,
          unchanged: true as const,
          reused: current === snapshot?.rows,
        }
      }
      if (!change.structural && current.size) {
        // Perubahan yang gagal tidak boleh mengubah izin atau file yang dipakai pemutar.
        const done = await apply(change.patch, new Map(current), change.cursor)
        if (done) return done
      }
    } catch (e) {
      if (!(e instanceof ApiError && [400, 410].includes(e.status))) throw e
    }
  }
  // Revalidate the selected tree for structural changes. Staging stays separate from the live index.
  for (let pass = 0; pass < 3; pass++) {
    const canResume = !pass && !rebuild && resume?.fingerprint === fingerprint
    const state: Checkpoint = canResume
      ? resume
      : {
          fingerprint,
          queue: roots.map((root) => ({ root })),
          seen: [],
          cursor: await api.start(),
          limited: false,
          generation: crypto.randomUUID(),
        }
    const prefix = 'stage:' + state.generation + ':'
    const rows = new Map<string, NodeRow>()
    if (canResume) {
      for (const node of (await db.getAll('sync', IDBKeyRange.bound(prefix, prefix + '\uffff'))) as NodeRow[])
        rows.set(node.id, node)
    } else {
      const tx = db.transaction('sync', 'readwrite')
      await tx.store.delete(IDBKeyRange.bound('stage:', 'stage:\uffff'))
      await tx.store.put(state, 'pending')
      await tx.done
    }
    while (state.queue.length) {
      signal.throwIfAborted()
      const job = state.queue.shift()!
      const { parent, root } = job
      const touched: NodeRow[] = []
      try {
        const batch = parent ? await api.list(parent, job.page) : { files: [await api.file(root)] }
        if (batch.incompleteSearch) throw Error('Pencarian Drive belum lengkap. Coba sinkronkan lagi.')
        if (batch.nextPageToken) {
          if (batch.nextPageToken === job.page) throw Error('Halaman Drive berulang.')
          state.queue.unshift({ ...job, page: batch.nextPageToken })
        }
        for (const r of batch.files) {
          if (!allowed(r) || (parent ? !r.parents?.includes(parent) : r.id !== root)) continue
          if (r.mimeType !== folder && !readable(r)) {
            state.limited = true
            continue
          }
          const existing = rows.get(r.id)
          const node: NodeRow = { ...r, roots: [...new Set([...(existing?.roots ?? []), root])].sort() }
          if (r.mimeType === folder) {
            const key = JSON.stringify([root, r.id])
            if (!state.seen.includes(key)) {
              state.seen.push(key)
              state.queue.push({ root, parent: r.id })
            }
          } else if (isSidecar(r.name)) {
            try {
              node.metadata = parseMetadata(await api.metadata(r))
            } catch (e) {
              if (e instanceof ApiError && e.status === 401) throw e
              state.limited = true
            }
          }
          rows.set(r.id, node)
          touched.push(node)
        }
      } catch (e) {
        if (!(e instanceof ApiError)) throw e
        if ([403, 404].includes(e.status)) {
          state.limited = true
          state.queue = state.queue.filter((q) => q.root !== root)
          for (const n of rows.values()) {
            n.roots = n.roots.filter((id) => id !== root)
            if (!n.roots.length) rows.delete(n.id)
            touched.push(n)
          }
        } else if (e.status === 400 && job.page && !job.restart)
          state.queue.unshift({ parent, root, restart: true })
        else throw e
      }
      signal.throwIfAborted()
      const tx = db.transaction('sync', 'readwrite')
      for (const n of touched)
        if (n.roots.length) void tx.store.put(n, prefix + n.id)
        else void tx.store.delete(prefix + n.id)
      void tx.store.put(state, 'pending')
      await tx.done
      progress(rows.size)
    }
    let change
    try {
      change = await delta(state.cursor, rows)
    } catch (e) {
      if (e instanceof ApiError && [400, 410].includes(e.status)) continue
      throw e
    }
    // File yang masuk selama pemindaian langsung disusulkan. Tanpa ini, unggahan panjang membuatnya mengulang terus.
    if (change.dirty && (change.structural || !(await merge(change.patch, rows)))) continue
    signal.throwIfAborted()
    const tx = db.transaction(['sync', 'nodes'], 'readwrite')
    const sync = tx.objectStore('sync'),
      nodes = tx.objectStore('nodes')
    await nodes.clear()
    for (const n of rows.values()) void nodes.put(n, n.id)
    void sync.put(
      {
        fingerprint,
        cursor: change.cursor,
        limited: state.limited,
        retryAt: state.limited ? Date.now() + 300000 : undefined,
      },
      'complete',
    )
    void sync.delete('pending')
    void sync.delete('built')
    void sync.delete(IDBKeyRange.bound(prefix, prefix + '\uffff'))
    await tx.done
    return {
      nodes: [...rows.values()],
      cursor: change.cursor,
      limited: state.limited,
      unchanged: false as const,
    }
  }
  throw Error('Arsip sedang berubah. Coba sinkronkan lagi.')
}
