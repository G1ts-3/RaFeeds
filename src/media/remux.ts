/**
 * Membongkar MPEG-TS dan FLV (H.264 + AAC) menjadi potongan MP4 untuk Media Source.
 * Isi video tidak diolah ulang, hanya bungkusnya yang diganti. Waktu memakai satuan 1/90000 detik.
 */
export const tick = 90000
export type Track = 'video' | 'audio'
export interface Frame {
  track: Track
  dts: number
  pts: number
  key: boolean
  data: Uint8Array
}
export interface Setup {
  codec: string
  /** Isi avcC untuk video, AudioSpecificConfig untuk audio. */
  config: Uint8Array
  /** Frekuensi inti audio, atau 90000 untuk video. */
  rate: number
  width: number
  height: number
  channels: number
}
type Out = (item: Frame | { track: Track; setup: Setup }) => void
export interface Demuxer {
  /** Trek yang dijanjikan file. Kosong berarti belum diketahui. */
  tracks: Set<Track>
  /** Mengembalikan sisa data bila isinya ternyata bukan format ini lagi. */
  push: (bytes: Uint8Array) => Uint8Array | undefined
  flush: () => void
  /** Pembaca baru untuk posisi lain di file yang sama. */
  fork: (out: Out) => Demuxer
}
const join = (parts: Uint8Array[]) => {
  const all = new Uint8Array(parts.reduce((n, p) => n + p.length, 0))
  let at = 0
  for (const p of parts) {
    all.set(p, at)
    at += p.length
  }
  return all
}
const equal = (a: Uint8Array | undefined, b: Uint8Array) =>
  !!a && a.length === b.length && a.every((v, i) => v === b[i])
const hex = (v: number) => v.toString(16).padStart(2, '0')

/** Ukuran gambar dari SPS H.264. */
export function spsSize(sps: Uint8Array) {
  const raw: number[] = []
  for (let i = 1; i < sps.length; i++) {
    if (sps[i] === 3 && sps[i - 1] === 0 && sps[i - 2] === 0) continue
    raw.push(sps[i])
  }
  let at = 24
  const bit = () => ((raw[at >> 3] ?? 0) >> (7 - (at++ & 7))) & 1
  const ue = () => {
    let zeros = 0
    while (!bit() && zeros < 31) zeros++
    let v = 1
    for (let i = 0; i < zeros; i++) v = v * 2 + bit()
    return v - 1
  }
  const se = () => {
    const v = ue()
    return v & 1 ? (v + 1) / 2 : -v / 2
  }
  const profile = raw[0]
  let chroma = 1
  ue()
  if ([100, 110, 122, 244, 44, 83, 86, 118, 128].includes(profile)) {
    chroma = ue()
    if (chroma === 3) bit()
    ue()
    ue()
    bit()
    if (bit())
      for (let i = 0; i < (chroma === 3 ? 12 : 8); i++) {
        if (!bit()) continue
        let last = 8,
          next = 8
        for (let j = 0; j < (i < 6 ? 16 : 64); j++) {
          if (next) next = (last + se() + 256) % 256
          last = next || last
        }
      }
  }
  ue()
  const order = ue()
  if (order === 0) ue()
  else if (order === 1) {
    bit()
    se()
    se()
    for (let n = ue(); n > 0; n--) se()
  }
  ue()
  bit()
  const w = ue() + 1,
    h = ue() + 1,
    frames = bit()
  if (!frames) bit()
  bit()
  const crop = bit() ? [ue(), ue(), ue(), ue()] : [0, 0, 0, 0],
    ux = chroma === 1 || chroma === 2 ? 2 : 1,
    uy = (chroma === 1 ? 2 : 1) * (2 - frames)
  return {
    width: w * 16 - (crop[0] + crop[1]) * ux,
    height: h * 16 * (2 - frames) - (crop[2] + crop[3]) * uy,
  }
}
function videoSetup(sps: Uint8Array, pps: Uint8Array): Setup {
  const high = [100, 110, 122, 244].includes(sps[1])
  return {
    codec: 'avc1.' + hex(sps[1]) + hex(sps[2]) + hex(sps[3]),
    config: join([
      new Uint8Array([1, sps[1], sps[2], sps[3], 255, 225, sps.length >> 8, sps.length & 255]),
      sps,
      new Uint8Array([1, pps.length >> 8, pps.length & 255]),
      pps,
      // Sampel 4:2:0 dengan 8 bit, satu-satunya yang dipakai rekaman siaran.
      new Uint8Array(high ? [253, 248, 248, 0] : []),
    ]),
    rate: tick,
    channels: 0,
    ...spsSize(sps),
  }
}
const rates = [96000, 88200, 64000, 48000, 44100, 32000, 24000, 22050, 16000, 12000, 11025, 8000, 7350]
function audioSetup(config: Uint8Array): Setup | undefined {
  const type = config[0] >> 3,
    rate = rates[((config[0] & 7) << 1) | (config[1] >> 7)]
  if (!rate) return
  return {
    // Frekuensi inti rendah berarti HE-AAC, walau tidak selalu ditulis di kepalanya.
    codec: 'mp4a.40.' + (type === 5 || type === 29 || rate <= 24000 ? 5 : 2),
    config,
    rate,
    channels: (config[1] >> 3) & 15 || 2,
    width: 0,
    height: 0,
  }
}

/** Membagi aliran H.264 menurut penanda 00 00 01. */
function units(b: Uint8Array) {
  const list: Uint8Array[] = []
  let start = -1
  for (let i = 0; i + 2 < b.length; i++) {
    if (b[i + 2] > 1) i += 2
    else if (b[i] === 0 && b[i + 1] === 0 && b[i + 2] === 1) {
      if (start >= 0) list.push(b.subarray(start, i))
      start = i + 3
      i += 2
    }
  }
  if (start >= 0) list.push(b.subarray(start))
  return list
    .map((u) => {
      let end = u.length
      while (end && !u[end - 1]) end--
      return u.subarray(0, end)
    })
    .filter((u) => u.length)
}

/** Awal paket MPEG-TS di sekitar `from`, atau -1. */
export function tsStart(b: Uint8Array, from = 0, reach = 188) {
  for (let i = from; i < from + reach && i + 188 * 4 < b.length; i++)
    if ([0, 1, 2, 3, 4].every((n) => b[i + 188 * n] === 71)) return i
  return -1
}
const window = 188 * 20
type Pes = { parts: Uint8Array[]; track: Track }
type TsKnown = { pmt: Set<number>; pids: Map<number, Track>; tracks: Set<Track> }
export function tsDemuxer(out: Out, known?: TsKnown): Demuxer {
  const pmt = known?.pmt ?? new Set<number>(),
    pids = known?.pids ?? new Map<number, Track>(),
    tracks = known?.tracks ?? new Set<Track>(),
    open = new Map<number, Pes>()
  let rest = new Uint8Array(0),
    sps: Uint8Array | undefined,
    pps: Uint8Array | undefined,
    sent: Uint8Array | undefined,
    asc: Uint8Array | undefined,
    tail = new Uint8Array(0),
    next = 0
  function section(p: Uint8Array, list: boolean) {
    const s = p.subarray(1 + p[0]),
      found = new Map<number, Track>()
    const end = Math.min(s.length, 3 + (((s[1] & 15) << 8) | s[2]) - 4)
    if (list && s[0] === 0) {
      // Siaran yang tersambung lagi bisa memakai nomor lama untuk isi yang berbeda.
      pmt.clear()
      for (let i = 8; i + 3 < end; i += 4) {
        if ((s[i] << 8) | s[i + 1]) pmt.add(((s[i + 2] & 31) << 8) | s[i + 3])
      }
    } else if (!list && s[0] === 2)
      for (let i = 12 + (((s[10] & 15) << 8) | s[11]); i + 4 < end;) {
        const pid = ((s[i + 1] & 31) << 8) | s[i + 2],
          track = s[i] === 0x1b ? 'video' : s[i] === 0x0f ? 'audio' : undefined
        if (track && ![...found.values()].includes(track)) found.set(pid, track)
        i += 5 + (((s[i + 3] & 15) << 8) | s[i + 4])
      }
    if (found.size) pids.clear()
    for (const [pid, track] of found) {
      pids.set(pid, track)
      tracks.add(track)
    }
  }
  const stamp = (b: Uint8Array, i: number) =>
    ((b[i] >> 1) & 7) * 2 ** 30 +
    ((b[i + 1] << 22) | ((b[i + 2] >> 1) << 15) | (b[i + 3] << 7) | (b[i + 4] >> 1))
  function finish(pid: number) {
    const pes = open.get(pid)
    open.delete(pid)
    if (!pes) return
    const b = join(pes.parts)
    if (b.length < 14 || b[0] || b[1] || b[2] !== 1 || !(b[7] & 128)) return
    const pts = stamp(b, 9),
      dts = b[7] & 64 ? stamp(b, 14) : pts,
      body = b.subarray(9 + b[8])
    if (pes.track === 'video') video(body, pts, dts)
    else audio(body, pts)
  }
  function video(b: Uint8Array, pts: number, dts: number) {
    const parts: Uint8Array[] = []
    let key = false
    for (const u of units(b)) {
      const type = u[0] & 31
      if (type === 7) sps = u.slice()
      else if (type === 8) pps = u.slice()
      if (type === 7 || type === 8 || type === 9) continue
      if (type === 5) key = true
      parts.push(new Uint8Array([u.length >>> 24, u.length >> 16, u.length >> 8, u.length]), u)
    }
    if (sps && pps && key) {
      const id = join([sps, pps])
      if (!equal(sent, id)) {
        sent = id
        out({ track: 'video', setup: videoSetup(sps, pps) })
      }
    }
    if (sent && parts.length) out({ track: 'video', dts, pts, key, data: join(parts) })
  }
  function audio(body: Uint8Array, pts: number) {
    const b = tail.length ? join([tail, body]) : body
    let i = 0,
      time = tail.length ? next : pts
    const left = tail.length
    while (i + 7 <= b.length) {
      if (b[i] !== 255 || (b[i + 1] & 246) !== 240) {
        i++
        continue
      }
      const size = ((b[i + 3] & 3) << 11) | (b[i + 4] << 3) | (b[i + 5] >> 5),
        head = b[i + 1] & 1 ? 7 : 9
      if (size <= head) {
        i++
        continue
      }
      if (i + size > b.length) break
      // Bingkai pertama yang dimulai di paket ini memakai waktu paketnya.
      if (left && i >= left && i - size < left) time = pts
      const kind = (b[i + 2] >> 6) + 1,
        index = (b[i + 2] >> 2) & 15,
        channels = ((b[i + 2] & 1) << 2) | (b[i + 3] >> 6),
        id = new Uint8Array([(kind << 3) | (index >> 1), ((index & 1) << 7) | (channels << 3)])
      if (rates[index]) {
        if (!equal(asc, id)) {
          asc = id
          out({ track: 'audio', setup: audioSetup(id)! })
        }
        out({ track: 'audio', dts: time, pts: time, key: true, data: b.slice(i + head, i + size) })
        time += (1024 * tick) / rates[index]
      }
      i += size
    }
    tail = b.slice(i)
    next = time
    if (tail.length > 8192) tail = new Uint8Array(0)
  }
  function packet(p: Uint8Array) {
    const pid = ((p[1] & 31) << 8) | p[2],
      start = !!(p[1] & 64),
      at = p[3] & 32 ? 5 + p[4] : 4
    if (!(p[3] & 16) || at >= 188) return
    const data = p.subarray(at)
    if (pid === 0 || pmt.has(pid)) {
      if (start) section(data, pid === 0)
      return
    }
    const track = pids.get(pid)
    if (!track) return
    if (start) {
      finish(pid)
      open.set(pid, { parts: [data], track })
    } else open.get(pid)?.parts.push(data)
  }
  return {
    tracks,
    push(bytes) {
      const b = rest.length ? join([rest, bytes]) : bytes
      let i = 0
      while (i + 188 <= b.length) {
        if (b[i] !== 71 || (i + 188 < b.length && b[i + 188] !== 71)) {
          // Bagian yang rusak dilewati. Bila tidak ada paket lagi, isinya sudah berganti format.
          const at = tsStart(b, i + 1, window)
          if (at < 0) {
            if (b.length - i < window + 188 * 5) break
            rest = new Uint8Array(0)
            this.flush()
            return b.slice(i)
          }
          i = at
          continue
        }
        packet(b.subarray(i, i + 188))
        i += 188
      }
      rest = b.slice(i)
      return
    },
    flush() {
      for (const pid of [...open.keys()]) finish(pid)
    },
    fork: (o) => tsDemuxer(o, { pmt, pids, tracks }),
  }
}

type FlvKnown = { tracks: Set<Track>; setups: Map<Track, Setup> }
export function flvDemuxer(out: Out, known?: FlvKnown): Demuxer {
  const tracks = known?.tracks ?? new Set<Track>(),
    setups = known?.setups ?? new Map<Track, Setup>()
  let rest = new Uint8Array(0),
    // Dari tengah file, awal tag dicari dulu.
    synced = false
  if (known) for (const [track, setup] of setups) out({ track, setup })
  const sizeAt = (b: Uint8Array, i: number) => (b[i + 1] << 16) | (b[i + 2] << 8) | b[i + 3]
  const tagAt = (b: Uint8Array, i: number) => {
    if (![8, 9, 18].includes(b[i]) || b[i + 8] || b[i + 9] || b[i + 10]) return false
    const end = i + 11 + sizeAt(b, i)
    if (end + 4 > b.length) return
    return ((b[end] << 24) | (b[end + 1] << 16) | (b[end + 2] << 8) | b[end + 3]) === end - i
  }
  function setup(track: Track, value: Setup | undefined) {
    if (!value || equal(setups.get(track)?.config, value.config)) return
    setups.set(track, value)
    tracks.add(track)
    out({ track, setup: value })
  }
  function tag(b: Uint8Array) {
    const time = ((b[7] << 24) | (b[4] << 16) | (b[5] << 8) | b[6]) * (tick / 1000),
      d = b.subarray(11)
    if (b[0] === 8 && d[0] >> 4 === 10 && d.length > 2) {
      if (!d[1]) setup('audio', audioSetup(d.slice(2)))
      else if (setups.has('audio')) out({ track: 'audio', dts: time, pts: time, key: true, data: d.slice(2) })
    } else if (b[0] === 9 && (d[0] & 15) === 7 && d.length > 5) {
      if (!d[1]) {
        const c = d.slice(5),
          sps = c.subarray(8, 8 + ((c[6] << 8) | c[7]))
        if (c.length > 12 && sps.length > 4)
          setup('video', {
            codec: 'avc1.' + hex(c[1]) + hex(c[2]) + hex(c[3]),
            config: c,
            rate: tick,
            channels: 0,
            ...spsSize(sps),
          })
      } else if (d[1] === 1 && setups.has('video')) {
        const shift = (((d[2] << 24) | (d[3] << 16) | (d[4] << 8)) >> 8) * (tick / 1000)
        out({ track: 'video', dts: time, pts: time + shift, key: d[0] >> 4 === 1, data: d.slice(5) })
      }
    }
  }
  return {
    tracks,
    push(bytes) {
      const b = rest.length ? join([rest, bytes]) : bytes
      let i = 0
      if (!synced && b.length >= 13 && b[0] === 70 && b[1] === 76 && b[2] === 86) {
        if (b[4] & 1) tracks.add('video')
        if (b[4] & 4) tracks.add('audio')
        i = b[8] + 4
        synced = true
      }
      while (i + 15 <= b.length) {
        const ok = tagAt(b, i)
        if (ok === undefined) {
          // Tag palsu saat mencari bisa mengaku sangat panjang.
          if (synced || sizeAt(b, i) < 2 ** 21) break
          i++
        } else if (ok) {
          synced = true
          const end = i + 11 + sizeAt(b, i)
          tag(b.subarray(i, end))
          i = end + 4
        } else {
          synced = false
          i++
        }
      }
      const other = synced ? -1 : tsStart(b, 0, b.length)
      if (other >= 0) {
        rest = new Uint8Array(0)
        return b.slice(other)
      }
      rest = b.slice(i)
      return
    },
    flush() {},
    fork: (o) => flvDemuxer(o, { tracks, setups }),
  }
}

/**
 * Rekaman siaran yang tersambung lagi kadang ditulis dengan format lain di file yang sama,
 * jadi pembacanya mengikuti isi data, bukan akhiran nama filenya.
 */
export function liveDemuxer(out: Out, known?: { ts: TsKnown; flv: FlvKnown }): Demuxer {
  const tracks = known?.ts.tracks ?? new Set<Track>(),
    all = known ?? {
      ts: { pmt: new Set<number>(), pids: new Map<number, Track>(), tracks },
      flv: { tracks, setups: new Map<Track, Setup>() },
    }
  let now: Demuxer | undefined,
    rest = new Uint8Array(0)
  return {
    tracks,
    push(bytes) {
      let left: Uint8Array | undefined = rest.length ? join([rest, bytes]) : bytes
      rest = new Uint8Array(0)
      while (left?.length) {
        if (!now) {
          if (left.length < 188 * 6) {
            rest = left.slice()
            return undefined
          }
          now = tsStart(left) >= 0 ? tsDemuxer(out, all.ts) : flvDemuxer(out, all.flv)
        }
        left = now.push(left)
        if (left) now = undefined
      }
      return undefined
    },
    flush: () => now?.flush(),
    fork: (o) => liveDemuxer(o, all),
  }
}

const u32 = (...v: number[]) => {
  const b = new Uint8Array(v.length * 4),
    view = new DataView(b.buffer)
  v.forEach((n, i) => view.setUint32(i * 4, n >>> 0))
  return b
}
const u16 = (...v: number[]) => new Uint8Array(v.flatMap((n) => [(n >> 8) & 255, n & 255]))
function box(name: string, ...parts: Uint8Array[]) {
  const size = parts.reduce((n, p) => n + p.length, 8)
  return join([u32(size), new TextEncoder().encode(name), ...parts])
}
const matrix = u32(65536, 0, 0, 0, 65536, 0, 0, 0, 0x40000000)
/** Bagian pembuka MP4 untuk satu trek. */
export function initSegment(track: Track, s: Setup) {
  const video = track === 'video'
  const sample = video
    ? box(
        'avc1',
        u16(0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, s.width, s.height),
        u32(0x480000, 0x480000, 0),
        u16(1),
        new Uint8Array(32),
        u16(24, 0xffff),
        box('avcC', s.config),
      )
    : box(
        'mp4a',
        u16(0, 0, 0, 1, 0, 0, 0, 0, s.channels, 16, 0, 0),
        u32(s.rate * 65536),
        box(
          'esds',
          u32(0),
          new Uint8Array([3, 23 + s.config.length, 0, 1, 0]),
          new Uint8Array([4, 15 + s.config.length, 64, 21, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]),
          new Uint8Array([5, s.config.length]),
          s.config,
          new Uint8Array([6, 1, 2]),
        ),
      )
  return join([
    box('ftyp', new TextEncoder().encode('iso5'), u32(1), new TextEncoder().encode('iso5iso6mp41')),
    box(
      'moov',
      box('mvhd', u32(0, 0, 0, 1000, 0, 65536), u16(256, 0), u32(0, 0), matrix, u32(0, 0, 0, 0, 0, 0, 2)),
      box(
        'trak',
        box(
          'tkhd',
          u32(3, 0, 0, 1, 0, 0, 0, 0),
          u16(0, 0, video ? 0 : 256, 0),
          matrix,
          u32(s.width * 65536, s.height * 65536),
        ),
        box(
          'mdia',
          box('mdhd', u32(0, 0, 0, s.rate, 0), u16(0x55c4, 0)),
          box(
            'hdlr',
            u32(0, 0),
            new TextEncoder().encode(video ? 'vide' : 'soun'),
            u32(0, 0, 0),
            new Uint8Array(1),
          ),
          box(
            'minf',
            video ? box('vmhd', u32(1, 0, 0)) : box('smhd', u32(0, 0)),
            box('dinf', box('dref', u32(0, 1), box('url ', u32(1)))),
            box(
              'stbl',
              box('stsd', u32(0, 1), sample),
              box('stts', u32(0, 0)),
              box('stsc', u32(0, 0)),
              box('stsz', u32(0, 0, 0)),
              box('stco', u32(0, 0)),
            ),
          ),
        ),
      ),
      box('mvex', box('trex', u32(0, 1, 1, 0, 0, 0))),
    ),
  ])
}
export type Sample = { duration: number; offset: number; key: boolean; data: Uint8Array }
/** Satu potongan MP4. `start` dan durasi memakai satuan trek. */
export function fragment(seq: number, start: number, samples: Sample[]) {
  const run = u32(
    ...samples.flatMap((s) => [s.duration, s.data.length, s.key ? 0x2000000 : 0x1010000, s.offset]),
  )
  const moof = (at: number) =>
    box(
      'moof',
      box('mfhd', u32(0, seq)),
      box(
        'traf',
        box('tfhd', u32(0x20000, 1)),
        box('tfdt', u32(0x1000000, Math.floor(start / 2 ** 32), start % 2 ** 32)),
        box('trun', u32(0x1000f01, samples.length, at), run),
      ),
    )
  return join([moof(moof(0).length + 8), box('mdat', ...samples.map((s) => s.data))])
}
