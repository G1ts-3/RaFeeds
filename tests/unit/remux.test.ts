import { readFileSync } from 'node:fs'
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  flvDemuxer,
  fragment,
  initSegment,
  liveDemuxer,
  tick,
  tsDemuxer,
  type Demuxer,
  type Frame,
  type Setup,
  type Track,
} from '../../src/media/remux'
import { Clock, locate, playbackError, plausible, remuxed, wrapped, type Point } from '../../src/media/stream'

const load = (name: string) => new Uint8Array(readFileSync('tests/fixtures/' + name + '.bin'))
function parse(make: (out: Parameters<typeof tsDemuxer>[0]) => Demuxer, bytes: Uint8Array, step = 4099) {
  const frames: Record<Track, Frame[]> = { video: [], audio: [] },
    setups: Partial<Record<Track, Setup>> = {}
  const demux = make((i) => {
    if ('setup' in i) setups[i.track] = i.setup
    else frames[i.track].push(i)
  })
  for (let i = 0; i < bytes.length; i += step) demux.push(bytes.subarray(i, i + step))
  demux.flush()
  return { frames, setups, demux }
}
describe('pemutar siaran', () => {
  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
    vi.useRealTimers()
  })
  function simulate() {
    vi.useFakeTimers()
    const media = Object.assign(new EventTarget(), { readyState: 'open', endOfStream: vi.fn() })
    const video = Object.assign(new EventTarget(), {
      src: 'blob:uji',
      error: null,
      currentTime: 0,
      seeking: false,
      buffered: { length: 0, start: () => 24, end: () => 40 },
    })
    vi.stubGlobal(
      'MediaSource',
      class {
        constructor() {
          return media
        }
      },
    )
    vi.stubGlobal('document', { querySelectorAll: () => [video] })
    vi.spyOn(URL, 'createObjectURL').mockReturnValue(video.src)
    return { video, media }
  }
  it('V02 · lompatan mundur tidak diambil alih timer sebelum event seeking', async () => {
    const { video, media } = simulate()
    vi.stubGlobal('fetch', () => new Promise(() => {}))
    const lease = remuxed(String, 1_000_000)
    try {
      media.dispatchEvent(new Event('sourceopen'))
      video.buffered.length = 1
      video.currentTime = 18
      video.seeking = true
      await vi.advanceTimersByTimeAsync(400)
      expect(video.currentTime).toBe(18)
      // Setelah lompatan selesai, celah kecil di depan tetap dilewati.
      video.seeking = false
      video.currentTime = 23.8
      await vi.advanceTimersByTimeAsync(400)
      expect(video.currentTime).toBeCloseTo(24.05)
    } finally {
      lease.dispose()
    }
  })
  it('V03 · respons kosong setelah potongan pertama berhenti setelah tiga kali coba ulang', async () => {
    const { video, media } = simulate()
    const bytes = load('siaran-ts')
    const requests: number[] = []
    vi.stubGlobal('fetch', async (url: string) => {
      const start = Number(url)
      if (start === 0) return new Response(bytes.slice(0, 40000))
      if (start === 40000) {
        requests.push(start)
        // Batasi juga simulasi bila pemutar mengalami regresi dan terus meminta data.
        return new Response('', { status: requests.length > 5 ? 503 : 200 })
      }
      return new Response(bytes.slice(start))
    })
    const lease = remuxed(String, bytes.length)
    try {
      media.dispatchEvent(new Event('sourceopen'))
      await vi.advanceTimersByTimeAsync(5000)
      expect(requests).toHaveLength(4)
      expect(media.endOfStream).toHaveBeenCalledExactlyOnceWith('network')
      expect(playbackError(video)).toBe('Sambungan media terputus.')
      video.src = 'blob:lain'
      expect(playbackError(video)).toContain('Format')
    } finally {
      lease.dispose()
    }
  })
})
describe('format siaran', () => {
  it.each([
    ['siaran-ts', tsDemuxer],
    ['siaran-flv', flvDemuxer],
  ] as const)('%s dibongkar utuh', (name, make) => {
    const { frames, setups, demux } = parse(make, load(name))
    expect([...demux.tracks].sort()).toEqual(['audio', 'video'])
    expect(setups.video).toMatchObject({ width: 144, height: 256 })
    expect(setups.video!.codec).toMatch(/^avc1\.64/)
    expect(setups.audio).toMatchObject({ codec: 'mp4a.40.2', rate: 44100, channels: 1 })
    expect(frames.video).toHaveLength(600)
    expect(frames.video.filter((f) => f.key)).toHaveLength(31)
    expect(frames.video.every((f, i) => !i || f.dts > frames.video[i - 1].dts)).toBe(true)
    expect(frames.audio.length * 1024).toBeGreaterThan(59.9 * 44100)
    const span = (frames.audio.at(-1)!.dts - frames.audio[0].dts) / tick
    expect(span).toBeCloseTo(60, 0)
    // Hasilnya tidak bergantung pada cara jaringan memotong data.
    const other = parse(make, load(name), 65537)
    expect(other.frames.video.map((f) => f.data.length)).toEqual(frames.video.map((f) => f.data.length))
  })
  it('dibaca dari tengah file', () => {
    for (const [name, make] of [
      ['siaran-ts', tsDemuxer],
      ['siaran-flv', flvDemuxer],
    ] as const) {
      const bytes = load(name),
        { demux } = parse(make, bytes.subarray(0, 60000)),
        half = parse(demux.fork, bytes.subarray(Math.floor(bytes.length / 2) + 7))
      expect(half.setups.video, name).toBeTruthy()
      expect(half.frames.video.length, name).toBeGreaterThan(200)
      expect(half.frames.video.length, name).toBeLessThan(400)
    }
  })
  it('format yang berganti di tengah file tetap terbaca', () => {
    const ts = load('siaran-ts'),
      flv = load('siaran-flv')
    for (const [a, b] of [
      [ts, flv],
      [flv, ts],
    ]) {
      const both = new Uint8Array(a.length + b.length)
      both.set(a)
      both.set(b, a.length)
      const { frames, demux } = parse(liveDemuxer, both)
      expect(frames.video.length).toBeGreaterThan(1195)
      expect(frames.audio.length).toBeGreaterThan(5100)
      // Setelah titik gantinya pernah dibaca, bagian mana pun bisa dibuka.
      const later = parse(demux.fork, both.subarray(both.length - 200000))
      expect(later.frames.video.length).toBeGreaterThan(80)
    }
  })
  it('nomor jalur boleh berganti setelah siaran tersambung lagi', () => {
    const first = load('siaran-ts'),
      later = first.slice()
    // Gambar memakai nomor yang tadinya milik daftar jalur, seperti rekaman yang ditemukan di arsip.
    const moved: Record<number, number> = { 256: 4096, 257: 256, 4096: 4097 }
    const swap = (i: number) => {
      const to = moved[((later[i] & 31) << 8) | later[i + 1]]
      if (to === undefined) return
      later[i] = (later[i] & 224) | (to >> 8)
      later[i + 1] = to & 255
    }
    for (let i = 0; i < later.length; i += 188) {
      const pid = ((later[i + 1] & 31) << 8) | later[i + 2]
      swap(i + 1)
      if (pid === 0) swap(i + 15)
      else if (pid === 4096) for (const j of [18, 23]) swap(i + j)
    }
    const { demux } = parse(liveDemuxer, first.subarray(0, 60000)),
      half = parse(demux.fork, later.subarray(188 * 2000))
    expect(half.frames.video.length).toBeGreaterThan(200)
    expect(half.frames.audio.length).toBeGreaterThan(900)
  })
  it('berkas rusak tidak membuat pembaca berhenti', () => {
    const noise = Uint8Array.from({ length: 70000 }, (_, i) => (i * 7919) % 256)
    for (const make of [tsDemuxer, flvDemuxer]) expect(parse(make, noise).frames.video).toEqual([])
    const bytes = load('siaran-ts')
    bytes.fill(0, 50000, 50700)
    expect(parse(tsDemuxer, bytes).frames.video.length).toBeGreaterThan(590)
  })
  it('potongan MP4 berukuran benar', () => {
    const { setups } = parse(tsDemuxer, load('siaran-ts'))
    const sizes = (b: Uint8Array) => {
      const list: [string, number][] = []
      for (let i = 0; i < b.length;) {
        const size = new DataView(b.buffer, b.byteOffset + i).getUint32(0)
        list.push([String.fromCharCode(...b.subarray(i + 4, i + 8)), size])
        i += size
      }
      return list
    }
    expect(sizes(initSegment('video', setups.video!)).map((x) => x[0])).toEqual(['ftyp', 'moov'])
    const piece = fragment(1, 2 ** 33, [
      { duration: 3000, offset: 0, key: true, data: new Uint8Array(10) },
      { duration: 3000, offset: 3000, key: false, data: new Uint8Array(5) },
    ])
    expect(sizes(piece)).toEqual([
      ['moof', piece.length - 23],
      ['mdat', 23],
    ])
  })
  it('waktu yang meloncat dirapatkan bersama untuk gambar dan suara', () => {
    const clock = new Clock(-500 * tick, () => 1)
    expect(clock.at('video', 500 * tick)).toBe(0)
    clock.at('audio', 500 * tick)
    clock.at('video', 500.1 * tick)
    clock.at('audio', 500.1 * tick)
    // Siaran tersambung lagi dari detik 30.
    expect(clock.at('video', 30 * tick) / tick).toBeCloseTo(0.2)
    expect(clock.at('audio', 30.02 * tick) / tick).toBeCloseTo(0.22)
    expect(clock.at('video', 30.1 * tick) / tick).toBeCloseTo(0.3)
    expect(clock.at('video', 90 * tick) / tick).toBeCloseTo(0.4)
  })
  it('posisi dicari dengan sedikit bacaan', async () => {
    const size = 3e9,
      length = 9000
    // Laju data dua kali lebih padat di paruh pertama.
    const time = (b: number) => (b < 2e9 ? (b / 2e9) * 4500 : 4500 + ((b - 2e9) / 1e9) * 4500)
    const known: Point[] = [
      [0, 0],
      [size, length],
    ]
    let last = 0
    for (const goal of [40, 1234, 4501, 8990, 1240]) {
      last = 0
      const at = await locate(goal, known, async (b) => (last++, time(b)))
      expect(goal - time(at)).toBeGreaterThanOrEqual(0)
      expect(goal - time(at)).toBeLessThan(11)
      expect(last).toBeLessThan(17)
    }
    // Tempat yang dekat dengan titik lama langsung ketemu.
    expect(last).toBe(0)
    expect(await locate(2, known, async () => 0)).toBe(0)
  })
  it('durasi yang mustahil tidak dipercaya', () => {
    expect(plausible(2.2e9, 9000)).toBe(true)
    expect(plausible(2.2e9, 103346)).toBe(false)
    expect(plausible(2.2e9, undefined)).toBe(false)
    expect(plausible(6e8, 96)).toBe(false)
  })
  it('hanya wadah siaran yang dibongkar', () => {
    expect(['video/mp2ts', 'video/mp2t', 'video/x-flv', 'video/mp4', 'audio/mp4'].map(wrapped)).toEqual([
      true,
      true,
      true,
      false,
      false,
    ])
  })
})
