import {
  fragment,
  initSegment,
  tick,
  liveDemuxer,
  tsStart,
  type Demuxer,
  type Frame,
  type Sample,
  type Setup,
  type Track,
} from './remux'
/** Wadah yang isinya didukung perangkat, tetapi harus dibongkar dulu. */
export const wrapped = (mime: string) => /^video\/(mp2ts?|x-flv)$/.test(mime)

/**
 * Menyatukan waktu dari rekaman yang siarannya sempat terputus. Loncatan yang tidak wajar dirapatkan,
 * dan kedua trek digeser dengan nilai yang sama supaya suara tetap pas dengan gambar.
 */
export class Clock {
  private shift: Partial<Record<Track, number>> = {}
  private last: Partial<Record<Track, number>> = {}
  private step: Partial<Record<Track, number>> = {}
  constructor(
    shift: number,
    /** Loncatan maju terbesar yang masih dianggap wajar, dalam detik. */
    private jump: () => number,
  ) {
    this.shift = { video: shift, audio: shift }
  }
  at(track: Track, raw: number) {
    let v = raw + this.shift[track]!
    const last = this.last[track]
    if (last !== undefined) {
      if (v < last - tick || v > last + this.jump() * tick) {
        const other = raw + this.shift[track === 'video' ? 'audio' : 'video']!
        const expected = last + (this.step[track] ?? 0)
        if (Math.abs(other - expected) < 1.5 * tick) v = other
        else v = expected
        this.shift[track] = v - raw
      } else if (v > last && v - last < tick) this.step[track] = v - last
      if (v <= last) v = last + 1
    }
    this.last[track] = v
    return v
  }
}
/** Titik yang sudah diketahui: posisi byte dan waktunya. */
export type Point = [byte: number, time: number]
/**
 * Mencari posisi byte untuk satu waktu, bila catatan waktu di file terus naik. Beberapa titik dibaca
 * sekaligus karena jaringan lebih lama menunggu daripada membaca, dan hasilnya disimpan di `known`.
 */
export async function locate(
  target: number,
  known: Point[],
  probe: (at: number) => Promise<number | undefined>,
) {
  if (target < 5) return 0
  for (let round = 0; ; round++) {
    const next = known.findIndex(([, t]) => t > target - 0.5),
      [lo, from] = known[(next < 0 ? known.length : Math.max(1, next)) - 1],
      [hi, to] = next < 0 ? known.at(-1)! : known[next]
    if (target - from <= 10 || hi - lo < 400000 || round > 5) return lo
    const guess = Math.min(0.97, Math.max(0.03, (target - 4 - from) / Math.max(1, to - from))),
      // Rentang di sekitar perkiraan, melebar bila perkiraannya terus meleset.
      wide = [0.05, 0.08, 0.2, 0.3, 0.3, 0.3][round],
      points = [-1, -0.3, 0.3, 1]
        .map((n) => Math.floor(lo + (hi - lo) * (guess + n * wide)))
        .filter((at) => at > lo && at < hi)
    const times = await Promise.all(points.map(probe))
    let found = false
    times.forEach((time, i) => {
      if (time === undefined || time <= from || time >= to) return
      found = true
      known.push([points[i], time])
    })
    if (!found) return Math.floor(lo + (hi - lo) * guess)
    known.sort((a, b) => a[0] - b[0])
  }
}
/** Durasi dari Drive kacau bila siarannya terputus. Laju data siaran selalu di kisaran ini. */
export const plausible = (size: number, seconds?: number) =>
  !!seconds && Number.isFinite(seconds) && size / seconds > 32000 && size / seconds < 4_000_000

const ahead = 30,
  behind = 30,
  part = 64 * 1024 * 1024

// Sebelum metadata pertama, Chromium bisa melaporkan kegagalan jaringan sebagai format tak didukung.
type Playback = Pick<HTMLMediaElement, 'src' | 'error'>
const interrupted = new WeakMap<Playback, string>()
export function playbackError(el: Playback) {
  return el.error?.code === 2 || interrupted.get(el) === el.src
    ? 'Sambungan media terputus.'
    : 'Format ini belum bisa diputar di perangkatmu.'
}

/**
 * Memutar MPEG-TS dan FLV lewat Media Source tanpa mengunduh seluruh file. `address` memberi alamat
 * untuk rentang byte. Posisi dikirim di alamat karena WebView tidak bisa membuka Range di atas 2 GB.
 */
export function remuxed(address: (from: number, length: number) => string, size: number, duration?: number) {
  const told = plausible(size, duration) ? duration : undefined
  const media = new MediaSource(),
    src = URL.createObjectURL(media)
  let stop: (() => void) | undefined
  media.addEventListener('sourceopen', () => {
    // Setelah file habis dibaca, potongan baru membuka lagi sumber yang sama.
    if (stop) return
    const el = [...document.querySelectorAll('video')].find((v) => v.src === src)
    if (el) stop = attach(el)
  })
  media.addEventListener('sourceclose', () => {
    stop?.()
    stop = undefined
  })
  function attach(el: HTMLVideoElement) {
    const life = new AbortController(),
      buffers: Partial<Record<Track, SourceBuffer>> = {}
    let run = new AbortController(),
      base: number | undefined,
      /** Waktu di file terus naik dari awal sampai akhir. */
      steady: Promise<boolean> | undefined,
      exact = false,
      length = told ?? 0,
      /** Isi lama belum dibuang, jadi jangan dianggap tujuan. */
      moving = false,
      packed = false,
      end = 0,
      seq = 0,
      root: Demuxer | undefined,
      /** Diisi bila formatnya berganti di tengah file. */
      primed: Promise<void> | undefined
    const known: Point[] = [[0, 0]],
      tailSize = Math.min(size, 188 * 2000),
      tail = collect(size - tailSize, tailSize)
    tail.catch(() => {})

    async function* read(from: number, signal: AbortSignal, limit = size - from) {
      const until = Math.min(size, from + limit)
      let at = from,
        failed = 0
      while (at < until) {
        signal.throwIfAborted()
        const start = at
        try {
          const response = await fetch(address(start, Math.min(part, until - start)), { signal })
          if (!response.ok || !response.body) throw Error('HTTP ' + response.status)
          const reader = response.body.getReader()
          try {
            for (;;) {
              const { done, value } = await reader.read()
              if (done) break
              if (!value.length) continue
              failed = 0
              at += value.length
              yield value
            }
          } finally {
            await reader.cancel().catch(() => {})
          }
          // Ukur kemajuan per respons, termasuk sambungan setelah sebagian data sudah diterima.
          if (at === start) throw new TypeError('Respons media kosong.')
        } catch (e) {
          if (signal.aborted || ++failed > 3) throw e
          await new Promise((done) => setTimeout(done, 700 * failed))
        }
      }
    }
    async function collect(from: number, limit: number) {
      const all = new Uint8Array(limit)
      let at = 0
      for await (const bytes of read(from, life.signal, limit)) {
        all.set(bytes.subarray(0, limit - at), at)
        at += bytes.length
      }
      return all
    }
    async function packets(at: number) {
      for await (const b of read(at, life.signal, 6000)) if (b.length > 940) return tsStart(b) >= 0
      return false
    }
    /** Waktu pertama dan terakhir di satu potongan kecil. */
    async function times(from: number, limit: number, signal: AbortSignal, first = false) {
      const seen: number[] = []
      const demux = root!.fork((i) => 'dts' in i && seen.push(i.dts))
      for await (const bytes of read(from, signal, limit)) {
        demux.push(bytes)
        if (first && seen.length) return seen
      }
      demux.flush()
      return seen
    }
    const idle = (b: SourceBuffer) =>
      b.updating ? new Promise((done) => b.addEventListener('updateend', done, { once: true })) : undefined
    async function append(track: Track, data: Uint8Array, signal: AbortSignal) {
      const b = buffers[track]!
      for (let i = 0; ; i++) {
        await idle(b)
        signal.throwIfAborted()
        try {
          b.appendBuffer(data as Uint8Array<ArrayBuffer>)
          await idle(b)
          return
        } catch (e) {
          if (!(e instanceof DOMException) || e.name !== 'QuotaExceededError' || i > 60) throw e
          const old = el.currentTime - 5
          if (old > 0) b.remove(0, old)
          await new Promise((done) => setTimeout(done, 1000))
        }
      }
    }
    const inside = (t: number) => {
      for (let i = 0; i < el.buffered.length; i++)
        if (t >= el.buffered.start(i) - 0.05 && t < el.buffered.end(i) - 0.05) return true
      return false
    }

    /** Membaca dari satu posisi. `goal` adalah waktu yang diminta pengguna. */
    async function pump(from: number, goal: number, signal: AbortSignal): Promise<boolean> {
      const setups: Partial<Record<Track, Setup>> = {},
        fresh = new Set<Track>(),
        wait: Frame[] = [],
        queue: Record<Track, Frame[]> = { video: [], audio: [] },
        due: Partial<Record<Track, number>> = {}
      let clock: Clock | undefined,
        ready = !!Object.keys(buffers).length,
        taken = 0
      const take = (item: Frame | { track: Track; setup: Setup }) => {
        if ('setup' in item) {
          // Sisa bingkai lama ditulis dulu dengan pengaturan lamanya.
          if (setups[item.track]) {
            changed.push([item.track, queue[item.track].splice(0), setups[item.track]!])
            delete due[item.track]
          }
          setups[item.track] = item.setup
          fresh.add(item.track)
        } else if (!clock) {
          if (item.track === 'video' ? item.key : !demux.tracks.has('video')) start(item)
          else if (item.track === 'audio') wait.push(item)
        } else place(item)
      }
      const changed: [Track, Frame[], Setup][] = []
      function start(first: Frame) {
        base ??= first.dts
        let shift = -base
        const at = (first.pts + shift) / tick
        // Posisi yang tidak masuk akal ditaruh tepat di waktu yang diminta, jadi pemutar tidak pernah buntu.
        if (from && (!exact || at < goal - 30 || at > goal + 10)) shift = goal * tick - first.pts
        clock = new Clock(shift, () => (exact ? length : 1))
        place(first)
        for (const f of wait.splice(0)) if (f.dts >= first.dts - tick / 2) place(f)
      }
      function place(f: Frame) {
        const dts = clock!.at(f.track, f.dts)
        if (dts >= 0) queue[f.track].push({ ...f, dts, pts: dts + Math.max(0, f.pts - f.dts) })
      }
      const demux = root ? root.fork(take) : liveDemuxer(take)
      root ??= demux

      async function write(track: Track, frames: Frame[], setup: Setup) {
        if (!frames.length || !buffers[track]) return
        const scale = setup.rate / tick,
          samples: Sample[] = []
        let first = Math.round(frames[0].dts * scale)
        if (track === 'audio') {
          const expected = due.audio
          if (expected !== undefined && Math.abs(first - expected) < setup.rate * 0.08) first = expected
          for (const f of frames) samples.push({ duration: 1024, offset: 0, key: true, data: f.data })
          due.audio = first + frames.length * 1024
        } else
          frames.forEach((f, i) => {
            const gap = (frames[i + 1]?.dts ?? due.video ?? f.dts + 3000) - f.dts
            samples.push({
              duration: Math.round(gap > 0 && gap < tick ? gap : 3000),
              offset: Math.round(f.pts - f.dts),
              key: f.key,
              data: f.data,
            })
          })
        await append(track, fragment(++seq, first, samples), signal)
        end = Math.max(end, frames.at(-1)!.dts / tick)
      }
      async function drain(last = false) {
        const tracks = [...demux.tracks]
        if (!ready) {
          // Semua trek didaftarkan sebelum potongan pertama. Suara yang tak kunjung datang ditinggal.
          if (!tracks.length || !clock) return
          if (!tracks.every((t) => setups[t]) && taken < 3_000_000 && !last) return
          for (const t of tracks) {
            const s = setups[t]
            if (!s) continue
            const type = t + '/mp4; codecs="' + s.codec + '"'
            if (!MediaSource.isTypeSupported(type)) throw Error('codec')
            buffers[t] = media.addSourceBuffer(type)
          }
          if (!length) length = await estimate(signal)
          media.duration = length
          ready = true
        }
        for (const [track, frames, setup] of changed.splice(0)) {
          await write(track, frames, setup)
          delete due[track]
        }
        for (const track of fresh) {
          if (buffers[track]) await append(track, initSegment(track, setups[track]!), signal)
        }
        fresh.clear()
        for (const track of tracks) {
          const list = queue[track]
          // Bingkai terakhir menunggu penerusnya supaya durasinya diketahui.
          const count = track === 'video' && !last ? list.length - 1 : list.length
          if (count <= 0) continue
          const frames = list.splice(0, count)
          due.video = track === 'video' ? list[0]?.dts : due.video
          await write(track, frames, setups[track]!)
        }
        for (const b of Object.values(buffers)) {
          await idle(b)
          signal.throwIfAborted()
          const old = el.currentTime - behind
          if (b.buffered.length && b.buffered.start(0) < old - 15) {
            b.remove(0, old)
            await idle(b)
          }
        }
      }
      let held = 0
      for await (const bytes of read(from, signal)) {
        if (!from && !taken) packed = tsStart(bytes) >= 0
        taken += bytes.length
        held += bytes.length
        demux.push(bytes)
        if (!clock && taken > 12_000_000) return false
        // Potongan kecil di awal agar cepat tampil, lebih besar setelahnya.
        if (held < (ready ? 262144 : 65536)) continue
        held = 0
        await drain()
        if (ready) steady ??= check()
        while (end - el.currentTime > ahead) {
          await new Promise((done) => setTimeout(done, 250))
          signal.throwIfAborted()
        }
      }
      demux.flush()
      if (!clock) return false
      await drain(true)
      signal.throwIfAborted()
      if (media.readyState === 'open' && ready) media.endOfStream()
      return ready
    }
    /** Durasi dari laju data di beberapa titik. */
    async function estimate(signal: AbortSignal) {
      const limit = Math.min(size, 700000)
      const spans = await Promise.all(
        [0.1, 0.3, 0.5, 0.7, 0.9].map(async (at) => {
          const list = await times(Math.floor((size - limit) * at), limit, signal).catch(() => [])
          let sum = 0
          list
            .sort((a, b) => a - b)
            .forEach((t, i) => i && t - list[i - 1] < tick && (sum += t - list[i - 1]))
          return sum / tick
        }),
      )
      const found = spans.filter((s) => s > 0)
      return found.length ? (size / limit) * (found.reduce((a, b) => a + b) / found.length) : size / 200000
    }
    /** Mencari tempat formatnya berganti, karena pengaturan gambar FLV hanya ditulis sekali di awalnya. */
    async function prime() {
      let lo = 0,
        hi = size - 6000
      while (hi - lo > 100000) {
        // Beberapa titik sekaligus, karena menunggu jaringan lebih lama daripada membacanya.
        const points = [1, 2, 3, 4, 5].map((n) => Math.floor(lo + ((hi - lo) * n) / 6)),
          found = await Promise.all(points.map(packets)),
          at = found.indexOf(false)
        if (at) lo = points[(at < 0 ? points.length : at) - 1]
        if (at >= 0) hi = points[at]
      }
      const demux = root!.fork(() => {})
      for await (const bytes of read(lo, life.signal, 600000)) demux.push(bytes)
    }
    async function check() {
      try {
        const bytes = await tail,
          seen: number[] = []
        // Awalnya paket siaran tetapi akhirnya bukan: formatnya berganti di tengah.
        if (mixed(bytes)) {
          primed ??= prime().catch(() => {})
          return false
        }
        const demux = root!.fork((i) => 'dts' in i && seen.push(i.dts))
        demux.push(bytes)
        demux.flush()
        if (!seen.length || base === undefined) return false
        const span = (seen.at(-1)! - base) / tick
        exact = span > 1 && Math.abs(span - length) < length * 0.15
        if (exact) known.push([size, span])
        return exact
      } catch {
        steady = undefined
        return false
      }
    }
    const mixed = (end: Uint8Array) => packed && tsStart(end) < 0
    async function go(goal: number, delay: number) {
      moving = true
      run.abort()
      run = new AbortController()
      const signal = AbortSignal.any([run.signal, life.signal])
      try {
        if (delay) await new Promise((done) => setTimeout(done, delay))
        signal.throwIfAborted()
        for (const b of Object.values(buffers)) {
          await idle(b)
          signal.throwIfAborted()
          // Potongan yang belum utuh dibuang, lalu isinya dikosongkan.
          if (media.readyState === 'open') b.abort()
          b.remove(0, Infinity)
          await idle(b)
        }
        signal.throwIfAborted()
        moving = false
        end = goal
        let at = 0
        if (goal > 0 && base !== undefined) {
          if (await (steady ??= check()))
            at = await locate(goal, known, async (b) => {
              const list = await times(b, 400000, signal, true)
              return list.length ? (list[0] - base!) / tick : undefined
            })
          else {
            at = goal < 3 ? 0 : Math.floor((goal / length) * size)
            if (primed && !(await packets(at))) await primed
          }
        }
        signal.throwIfAborted()
        for (let i = 0; i < 4; i++) {
          if (await pump(Math.min(at, Math.max(0, size - Math.min(1_000_000, size * 0.02))), goal, signal))
            return
          if (!at) throw Error('kosong')
          at = Math.max(0, at - 4_000_000 * (i + 1))
        }
        throw Error('kosong')
      } catch (e) {
        if (signal.aborted || media.readyState !== 'open') return
        for (const b of Object.values(buffers)) await idle(b)
        if (signal.aborted || media.readyState !== 'open') return
        const network = e instanceof TypeError || /^HTTP/.test(String((e as Error).message))
        if (network) interrupted.set(el, src)
        media.endOfStream(network ? 'network' : 'decode')
      }
    }
    let handledSeek: number | undefined
    el.addEventListener(
      'seeking',
      () => {
        handledSeek = el.currentTime
        if (moving || !inside(handledSeek)) void go(handledSeek, 150)
      },
      { signal: life.signal },
    )
    el.addEventListener(
      'seeked',
      () => {
        handledSeek = undefined
      },
      { signal: life.signal },
    )
    // Celah kecil karena siaran putus atau bingkai kunci yang terlambat dilewati.
    const skip = setInterval(() => {
      const t = el.currentTime
      // currentTime dan seeking berubah sebelum event seeking. Saat itu buffer masih milik posisi lama.
      if (moving || (el.seeking && t !== handledSeek)) return
      if (el.seeking ? inside(t) : inside(t + 0.1)) return
      for (let i = 0; i < el.buffered.length; i++) {
        const s = el.buffered.start(i)
        if (s > t && (exact || s - t < 15)) {
          el.currentTime = s + 0.05
          return
        }
      }
    }, 400)
    life.signal.addEventListener('abort', () => clearInterval(skip))
    void go(0, 0)
    return () => life.abort()
  }
  return {
    src,
    dispose: () => {
      stop?.()
      URL.revokeObjectURL(src)
    },
  }
}
