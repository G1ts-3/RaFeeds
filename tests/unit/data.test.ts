import { shuffle } from '../../src/features/queue'
import 'fake-indexeddb/auto'
import { describe, it, expect, vi, afterEach } from 'vitest'
import { openDB } from 'idb'
import { channelsFor, database, movedIds, namespace, replacePosts, page, closeDB } from '../../src/data/db'
import { fixture } from '../../src/data/demo'
import { fmt, resume, match, mergeMarks, storyRings, type Post, type Scope } from '../../src/domain/model'
import { collectFaces } from '../../src/data/faces'
import {
  guessed,
  legacy,
  parseMetadata,
  assemble,
  assembleSoftly,
  folder,
  type FileRow,
  type NodeRow,
} from '../../src/domain/importer'
import { scan, ApiError, type Reader } from '../../src/sync/scan'
import { apiClient } from '../../src/data/drive'
import { byteCount, rangeFor, sniff, validateRange, boundedBytes } from '../../src/media/limits'
const scope = (accountKey = 'simulation'): Scope => ({
  accountKey,
  space: 'creator',
  sourceKey: 'test',
  epoch: 1,
})
const file = (id: string, root = 'root'): FileRow => ({
  id,
  parents: [root],
  mimeType: 'image/jpeg',
  capabilities: { canDownload: true },
  name: 'ig_post_nara.kota_sabtu_12-12-2026.jpg',
  version: '1',
})
const row = (id: string): NodeRow => ({ ...file(id), roots: ['root'] })
const seed = {
  schemaVersion: 1,
  platform: 'instagram',
  kind: 'post',
  creator: { handle: 'nara.kota' },
  savedAt: '2026-12-12T11:15:00Z',
  sourcePostId: 'album',
  caption: '<script>noop</script>',
  assets: [
    { index: 1, mimeType: 'image/jpeg', fileId: 'second' },
    { index: 0, mimeType: 'image/jpeg', fileId: 'first' },
  ],
}
const sidecar: NodeRow = {
  ...row('meta'),
  name: 'rk-post-one.v1.json',
  mimeType: 'application/json',
  metadata: parseMetadata(JSON.stringify(seed)),
}
afterEach(() => {
  vi.unstubAllGlobals()
  vi.useRealTimers()
})
describe('Data demo', () => {
  it('F01 F06 · urutan, kanal, pencarian dan pemisahan Story', () => {
    const posts = fixture()
    expect(posts.map((p) => p.assets.length).reduce((a, b) => a + b)).toBe(11)
    expect(new Set(posts.map((p) => p.channel.id)).size).toBe(6)
    expect(
      posts
        .filter((p) => match(p, { mode: 'feed' }))
        .map((p) => p.id)
        .join(''),
    ).toBe('ABCFGH')
    expect(
      posts
        .filter((p) => match(p, { mode: 'stories' }))
        .map((p) => p.id)
        .join(''),
    ).toBe('DE')
    expect(
      posts
        .filter((p) => match(p, { mode: 'clips' }))
        .map((p) => p.id)
        .join(''),
    ).toBe('CFH')
    expect(posts.filter((p) => match(p, { q: '12 des', type: 'Foto' }))).toHaveLength(2)
    expect(posts.filter((p) => match(p, { q: 'NARA_KOTA' }))[0].id).toBe('F')
  })
  it('D04 · slide tambahan dan Story memperbarui indeks tanpa menambah hitungan Beranda', async () => {
    const db = await database(scope('slide-story'))
    const [album, , , story] = fixture()
    try {
      await replacePosts(db, [{ ...album, assets: album.assets.slice(0, 1) }])
      expect(await replacePosts(db, [album])).toMatchObject({ changed: true, added: 0, addedFeed: [] })
      expect(await replacePosts(db, [album, story])).toMatchObject({ changed: true, added: 1, addedFeed: [] })
      expect((await replacePosts(db, [album, story])).changed).toBe(false)
      expect(await replacePosts(db, [])).toMatchObject({ changed: true, removed: [album.id, story.id] })
    } finally {
      await closeDB(db, true)
    }
  })
  it('F07 · ambang melanjutkan dan versi berubah', () => {
    const p = fixture()[6],
      a = p.assets[0]
    const test = (time: number, version = a.version) =>
      resume(p, { progress: { id: a.id, time, duration: 48, updated: 1, version } })
    expect([test(9), test(10), test(12), test(33), test(12, '2')]).toEqual([0, 10, 12, 0, 0])
  })
  it('S01 · namespace per akun dan ruang, cursor eksklusif', async () => {
    const a = await database(scope('A')),
      b = await database(scope('B')),
      other = await database({ ...scope('A'), space: 'oshi' })
    const rows = Array.from({ length: 61 }, (_, i) => ({ ...fixture()[0], id: String(i) }))
    await replacePosts(a, rows)
    const ids: string[] = []
    let cursor
    do {
      const r = await page(a, {}, cursor)
      ids.push(...r.items.map((p) => p.id))
      cursor = r.next
    } while (cursor)
    expect(new Set(ids).size).toBe(61)
    expect(ids).toHaveLength(61)
    expect((await page(b)).items).toHaveLength(0)
    expect((await page(other)).items).toHaveLength(0)
    await Promise.all([a, b, other].map((db) => closeDB(db, true)))
  })
  it('D07 · migrasi v1 mempertahankan data dan preferensi', async () => {
    const key = scope('old')
    const db = await openDB(namespace(key), 1, {
      upgrade(db) {
        db.createObjectStore('posts', { keyPath: 'id' })
        db.createObjectStore('marks')
      },
    })
    await db.put('posts', fixture()[0])
    await db.put('marks', { favorite: true }, 'A')
    db.close()
    const upgraded = await database(key)
    expect((await page(upgraded)).items[0].id).toBe('A')
    expect((await upgraded.get('marks', 'A'))?.favorite).toBe(true)
    await closeDB(upgraded, true)
  })
})
describe('D01 D02 S02 · aturan impor', () => {
  it('V05 · MKV terdeteksi dengan MIME standar atau generik dan tetap mengikuti pola kanal', () => {
    const yt = {
      ...row('ytmkv'),
      name: 'yt_post_Kanal Satu_sabtu_12-12-2026_Uji MKV.MKV',
      mimeType: 'application/octet-stream',
      size: '9663676416',
    }
    const live = { ...row('live'), name: 'sr_live_nara_sabtu_12-12-2026.mkv', mimeType: 'video/matroska' }
    const invalid = { ...row('invalid'), name: 'x.mkv', mimeType: 'image/jpeg' }
    const posts = assemble([yt, live, invalid]).posts
    expect(posts).toHaveLength(2)
    expect(posts.find((p) => p.assets[0].id === yt.id)).toMatchObject({
      caption: 'Uji MKV',
      channel: { name: 'Kanal Satu', platform: 'youtube' },
      assets: [{ mime: 'video/x-matroska', size: '9663676416' }],
    })
    expect(posts.find((p) => p.assets[0].id === live.id)).toMatchObject({ kind: 'live' })
  })
  it('YouTube memakai nama kanal dan judul lengkap, termasuk spasi dan angka', () => {
    expect(legacy('yt_post_NamaChannel_sabtu_12-12-2026_Judul Konser.mp4')).toEqual({
      platform: 'youtube',
      kind: 'post',
      handle: 'NamaChannel',
      caption: 'Judul Konser',
      date: '2026-12-12',
      copy: '',
    })
    expect(legacy('YT_post_Nama Kanal_東京 & Co._sabtu_12-12-2026_02_Konser Malam (Live).MP4')).toMatchObject(
      {
        handle: 'Nama Kanal_東京 & Co.',
        caption: '02_Konser Malam (Live)',
      },
    )
    const numeric = legacy('yt_post_Kanal Satu_sabtu_12-12-2026_007.mp4')
    expect(numeric?.caption).toBe('007')
    expect(numeric?.slide).toBeUndefined()
    expect(legacy('yt_post_Kanal Satu_minggu_12-12-2026_Konser.mp4')).toBeUndefined()
    expect(legacy('yt_post_Kanal Satu_sabtu_31-02-2026_Konser.mp4')).toBeUndefined()
    expect(legacy('ig_post_Kanal Satu_sabtu_12-12-2026_Konser.mp4')).toBeUndefined()
    expect(guessed('yt_post_Kanal Satu_12-12-2026_Konser Malam.mp4')).toMatchObject({
      platform: 'youtube',
      handle: 'Kanal Satu',
      caption: 'Konser Malam',
    })
    expect(
      parseMetadata(
        JSON.stringify({
          ...seed,
          platform: 'youtube',
          creator: { handle: 'Kanal Satu' },
          assets: [{ index: 0, mimeType: 'video/mp4', fileId: 'konser', durationMs: 14400000 }],
        }),
      )?.platform,
    ).toBe('youtube')
    expect(parseMetadata(JSON.stringify({ ...seed, platform: 'lain' }))).toBeUndefined()
  })
  it('D09 · awalan yt_post_ tidak menjadi bagian nama kanal atau memecah kanal yang sama', () => {
    const title = 'Judul yt_post_tetap'
    const movie = (id: string, name: string) => ({ ...row(id), name, mimeType: 'video/mp4' })
    const normal = movie('normal', 'yt_post_usrname_sabtu_12-12-2026_' + title + '.mp4')
    const twice = movie('twice', 'yt_post_YT_POST_usrname_sabtu_12-12-2026_' + title + '.mp4')
    const short = movie('short', 'yt_post_yt_post_usrname.mp4')
    const meta = {
      ...sidecar,
      metadata: parseMetadata(
        JSON.stringify({
          ...seed,
          platform: 'youtube',
          creator: { handle: 'yt_post_usrname', name: 'yt_post_Nama Kanal' },
          assets: [{ index: 0, mimeType: 'video/mp4', fileId: 'metaMovie' }],
        }),
      ),
    }
    const { posts } = assemble([normal, twice, short, meta, movie('metaMovie', 'konser.mp4')])
    expect(posts).toHaveLength(4)
    expect(new Set(posts.map((p) => p.channel.handle))).toEqual(new Set(['usrname']))
    expect(new Set(posts.map((p) => p.channel.id)).size).toBe(1)
    expect(posts.find((p) => p.assets[0].id === 'metaMovie')?.channel.name).toBe('Nama Kanal')
    expect(legacy(twice.name)).toMatchObject({ handle: 'usrname', caption: title })
    expect(guessed(short.name).handle).toBe('usrname')
    expect(guessed('yt_post_usrname.mp4').handle).toBe('usrname')
    expect(legacy('ig_post_yt_post_usrname_sabtu_12-12-2026.jpg')?.handle).toBe('yt_post_usrname')
    expect(legacy('yt_post_Nama_yt_post_Kanal_sabtu_12-12-2026_Konser.mp4')?.handle).toBe(
      'Nama_yt_post_Kanal',
    )
  })
  it('D09 · dua file bernama sama tetap satu kanal, garis bawah dan emoji tidak hilang', () => {
    const files = ['nara', 'nara', 'bima_kota'].map((name, i) => ({
      ...row('video' + i),
      name: 'yt_post_' + name + '_jumat_01-01-2027_' + (i === 2 ? 'Wisata sore 🇰🇷✅' : 'Ke taman') + '.mp4',
      mimeType: 'video/mp4',
    }))
    const { posts } = assemble(files)
    expect(posts.map((p) => p.channel.name)).toEqual(['nara', 'nara', 'bima_kota'])
    expect(posts[0].channel.id).toEqual(posts[1].channel.id)
    expect(posts[0].id).not.toEqual(posts[1].id)
    expect(posts[2].caption).toBe('Wisata sore 🇰🇷✅')
  })
  it('D09 · foto kanal YouTube hanya berlaku untuk kanal dan sumber Drive yang cocok', () => {
    const video = (id: string, name: string, root = 'root') => ({
      ...row(id),
      name: 'yt_post_' + name + '_jumat_01-01-2027_Konser.mp4',
      mimeType: 'video/mp4',
      roots: [root],
    })
    const photo = (id: string, name: string, roots = ['root']) => ({
      ...row(id),
      name,
      roots,
      size: '3200',
      imageMediaMetadata: { width: 128, height: 128 },
    })
    const { posts } = assemble([
      video('channel', 'Kanal Satu'),
      video('otherRoot', 'Kanal Satu', 'rk2'),
      video('missingPhoto', 'Kanal Dua'),
      photo('sameHandleIG', 'ig_post_Kanal_Satu_jumat_01-01-2027.jpg'),
      photo('correct', 'yt_avatar_kanal satu.jpg'),
      photo('wrong', 'yt_avatar_kanal dua.jpg', ['rk2']),
    ])
    expect(posts).toHaveLength(4)
    const avatar = (id: string) => posts.find((p) => p.assets[0].id === id)?.channel.avatarAsset?.id
    expect(avatar('channel')).toBe('correct')
    expect(avatar('otherRoot')).toBeUndefined()
    expect(avatar('missingPhoto')).toBeUndefined()
    expect(avatar('sameHandleIG')).toBe('sameHandleIG')
  })
  it('YouTube masuk pencarian, filter dan antrean foto kanal publik', async () => {
    const db = await database(scope('youtube'))
    try {
      const movie: NodeRow = {
        ...row('konser'),
        mimeType: 'video/mp4',
        size: '9663676416',
        videoMediaMetadata: { width: 1920, height: 1080, durationMillis: '14405000' },
        name: 'yt_post_Studio_sabtu_12-12-2026_Konser Malam.mp4',
      }
      const { posts } = assemble([movie, { ...row('foto'), name: 'ig_post_Studio_sabtu_12-12-2026.jpg' }])
      await replacePosts(db, posts)
      const { items } = await page(db, {
        mode: 'feed',
        platform: 'youtube',
        type: 'Video',
        q: 'konser malam',
      })
      expect(items).toHaveLength(1)
      const [p] = items
      expect(p.kind).toBe('post')
      expect(p.assets[0].size).toBe('9663676416')
      expect(fmt(p.assets[0].duration!)).toBe('4:00:05')
      expect((await page(db, { channels: [p.channel.id] })).items.map((item) => item.id)).toEqual([p.id])
      expect(await db.count('channels')).toBe(2)
      const fetch = vi.fn(async () => Response.json({ status: 'fresh' }))
      vi.stubGlobal('fetch', fetch)
      vi.stubGlobal('document', { hidden: false })
      vi.stubGlobal('navigator', { onLine: true })
      await collectFaces([p.channel], new AbortController().signal, () => {})
      expect(fetch).toHaveBeenCalledExactlyOnceWith('/faces/get?p=youtube&h=Studio', {
        signal: expect.any(AbortSignal),
      })
    } finally {
      await closeDB(db, true)
    }
  })
  it('validasi kalender dan handle', () => {
    expect(legacy('tt_post_nara_kota_sabtu_12-12-2026.mp4')?.handle).toBe('nara_kota')
    expect(legacy('ig_story_nara.kota_jumat_11-12-2026.jpg')?.kind).toBe('story')
    expect(legacy('tw_post_bima_kamis_29-02-2024.jpg')?.date).toBe('2024-02-29')
    expect(legacy('ig_post_nara.kota_sabtu_12-12-2026_02.jpg')).toMatchObject({
      handle: 'nara.kota',
      platform: 'instagram',
      kind: 'post',
      date: '2026-12-12',
      slide: 2,
    })
    expect(legacy('SoraStudio_IDN_sore261209183025_20261209-183041.mp4')).toMatchObject({
      handle: 'SoraStudio',
      platform: 'idn',
      kind: 'live',
      date: '2026-12-09',
    })
    for (const invalid of [
      'ig_post_nara_sabtu_29-02-2025.jpg',
      'tt_post_nara_minggu_12-12-2026.mp4',
      'IMG_0051.JPG',
    ])
      expect(legacy(invalid)).toBeUndefined()
  })
  it('caption di akhir nama file RaKeepsake', () => {
    const base = 'ig_post_nara_kota_sabtu_12-12-2026'
    for (const [tail, slide, caption] of [
      ['', undefined, ''],
      ['_02', 2, ''],
      ['_Latihan hari ini seru banget! JKT48 26', undefined, 'Latihan hari ini seru banget! JKT48 26'],
      ['_02_Kenangan sore 26', 2, 'Kenangan sore 26'],
      ['_02_v1.5 rilis 🎉 (akhirnya)', 2, 'v1.5 rilis 🎉 (akhirnya)'],
      ['_Kenangan sore_02', undefined, 'Kenangan sore'],
      ['_03_おはよう_04', 3, 'おはよう'],
      ['_02_02', 2, ''],
      ['_1764000000000', undefined, ''],
      ['_02_1764000000000', 2, ''],
      ['_Pagi_1764000000000', undefined, 'Pagi'],
    ] as const)
      expect(legacy(base + tail + '.jpg'), tail).toMatchObject({
        handle: 'nara_kota',
        date: '2026-12-12',
        slide,
        caption,
      })
    for (const [tail, slide, copy] of [
      ['_02 (1)', 2, ' (1)'],
      ['_02 (1) (1)', 2, ' (1) (1)'],
      ['_02 (1)_1764000000000', 2, ' (1)'],
      [' (1)', undefined, ' (1)'],
    ] as const)
      expect(legacy(base + tail + '.jpg'), tail).toMatchObject({
        handle: 'nara_kota',
        slide,
        caption: '',
        copy,
      })
    expect(legacy('Sora_IDN_sore_20261209-183041 (1).mp4')).toMatchObject({ handle: 'Sora', copy: ' (1)' })
    const photo = (id: string, tail: string, time: string): NodeRow => ({
      ...row(id),
      name: base + tail + '.jpg',
      createdTime: '2026-12-12T10:00:' + time + 'Z',
    })
    // Dua album di hari yang sama terunggah bersamaan. Caption memisahkannya.
    const { posts, review } = assemble([
      photo('a1', '_01_Pagi', '00'),
      photo('b1', '_01_Malam', '01'),
      photo('a2', '_02_Pagi', '02'),
      photo('b2', '_02_Malam', '03'),
      photo('c', '_Sendiri', '04'),
    ])
    expect(review).toEqual([])
    expect(Object.fromEntries(posts.map((p) => [p.caption, p.assets.map((a) => a.id)]))).toEqual({
      Pagi: ['a1', 'a2'],
      Malam: ['b1', 'b2'],
      Sendiri: ['c'],
    })
  })
  it('salinan berisi media lain tampil, salinan berukuran sama tidak', () => {
    const base = 'tw_post_nara_sabtu_12-12-2026'
    const photo = (id: string, tail: string, size: string): NodeRow => ({
      ...row(id),
      name: base + tail + '.jpg',
      size,
      createdTime: '2026-12-12T10:00:00Z',
    })
    const { posts, review } = assemble([
      photo('a1', '_01', '10'),
      photo('a2', '_02', '20'),
      photo('b1', '_01 (1)', '11'),
      photo('b2', '_02 (1)', '21'),
      photo('kembar', '_01 (1) (1)', '10'),
      photo('kembar2', '_02 (2)', '21'),
      photo('lain', '_02 (2)', '33'),
    ])
    expect(review.sort()).toEqual(['kembar', 'kembar2'])
    expect(posts.map((p) => p.assets.map((a) => a.id)).sort()).toEqual([['a1', 'a2'], ['b1', 'b2'], ['lain']])
    expect(new Set(posts.map((p) => p.channel.id)).size).toBe(1)
  })
  it('kanal diambil dari nama file di luar pola', () => {
    for (const [name, handle, platform, kind, caption] of [
      ['tt_post_nara_minggu_12-12-2026.mp4', 'nara', 'tiktok', 'post', ''],
      ['tw_post_nara_kota__12-12-2026_02_Pagi_cerah.jpg', 'nara_kota_', 'x', 'post', 'Pagi cerah'],
      ['ig_nara.kota_02.jpg', 'nara.kota', 'instagram', 'post', ''],
      ['ig_story_nara_sabtu_29-02-2025.jpg', 'nara', 'instagram', 'story', ''],
      ['IMG_0051.JPG', 'IMG', 'lain', 'post', ''],
      ['VID-20261226-WA0003.mp4', 'VID', 'lain', 'post', ''],
      ['Konser Nara 2026-12-12 lagu pembuka.mp4', 'Konser Nara', 'lain', 'post', 'lagu pembuka'],
      ['video lucu (2).mp4', 'video lucu', 'lain', 'post', ''],
      ['20261226_101500.jpg', '20261226', 'lain', 'post', ''],
      ['12345.jpg', '12345', 'lain', 'post', ''],
      ['-1234567890123456789_121 (1).jpg', 'Telegram', 'lain', 'post', ''],
      ['2_1234567890123456789 (2).mp4', 'Telegram', 'lain', 'post', ''],
      ['2_1234567890123456789[1].mp4', 'Telegram', 'lain', 'post', ''],
      ['photo_2026-12-12_10-11-12.jpg', 'Telegram', 'lain', 'post', ''],
    ] as const)
      expect(guessed(name), name).toMatchObject({ handle, platform, kind, caption })
    const { posts, review } = assemble([
      { ...row('asli'), name: 'tt_post_nara_sabtu_12-12-2026.jpg' },
      { ...row('tebak'), name: 'tt_post_nara_minggu_12-12-2026.jpg' },
      { ...row('bebas'), name: 'Konser Nara.jpg' },
    ])
    expect(review).toEqual([])
    const [real, near, free] = ['asli', 'tebak', 'bebas'].map(
      (id) => posts.find((p) => p.assets[0].id === id)!.channel,
    )
    expect(near.id).toBe(real.id)
    expect([real.guess, near.guess, free.guess]).toEqual([undefined, true, true])
    const all = channelsFor(posts)
    expect(all.find((c) => c.id === real.id)?.guess).toBeUndefined()
    expect(all.find((c) => c.id === free.id)).toMatchObject({ guess: true, count: 1, name: 'Konser Nara' })
  })
  it('siaran .ts dan .flv serta suara .m4a ikut tampil', () => {
    const { posts, review } = assemble([
      { ...row('ts'), name: 'tt_live_nara_sabtu_12-12-2026.ts', mimeType: 'video/mp2ts' },
      { ...row('flv'), name: 'tt_live_nara_sabtu_12-12-2026.flv', mimeType: 'video/x-flv' },
      { ...row('m1'), name: 'tt_story_nara_sabtu_12-12-2026_audio.m4a', mimeType: 'audio/mpeg' },
      { ...row('m2'), name: 'tt_post_nara_sabtu_12-12-2026_audio (1).m4a', mimeType: 'audio/mp4' },
      { ...row('palsu'), name: 'tt_live_nara_sabtu_12-12-2026.ts', mimeType: 'video/mp4' },
    ])
    expect(review).toEqual([])
    const of = (id: string) => posts.find((p) => p.assets[0].id === id)
    expect(posts).toHaveLength(4)
    expect([of('ts')?.kind, of('flv')?.kind, of('m1')?.kind, of('m2')?.kind]).toEqual([
      'live',
      'live',
      'post',
      'post',
    ])
    expect(posts.map((p) => p.caption).join('')).toBe('')
    expect(new Set(posts.map((p) => p.channel.id)).size).toBe(1)
    expect(channelsFor(posts)[0].types.sort()).toEqual(['Audio', 'Live'])
  })
  it('unduhan Telegram masuk satu kanal dan salinannya tampil sekali', () => {
    const { posts, review } = assemble([
      { ...row('a'), name: '-1234567890123456789_121.jpg', size: '10' },
      { ...row('a1'), name: '-1234567890123456789_121 (1).jpg', size: '10' },
      { ...row('a2'), name: '-1234567890123456789_121 (2).jpg', size: '99' },
      { ...row('a3'), name: '-1234567890123456789_121.jpg', size: '10' },
      { ...row('b1'), name: '-1234567890123456780_121 (1).jpg', size: '10' },
      { ...row('b2'), name: '-1234567890123456780_121 (2).jpg', size: '10' },
    ])
    expect(posts.map((p) => p.assets[0].id).sort()).toEqual(['a', 'a2', 'b1'])
    expect(review.sort()).toEqual(['a1', 'a3', 'b2'])
    expect(new Set(posts.map((p) => p.channel.id)).size).toBe(1)
  })
  it('grup carousel nama lama bersuffix _01.._NN dan avatar kreator', () => {
    const s1: NodeRow = {
      ...row('s1'),
      name: 'ig_post_nara.kota_sabtu_12-12-2026_01.jpg',
      size: '500000',
      imageMediaMetadata: { width: 1080, height: 1080 },
      createdTime: '2026-12-12T10:00:00Z',
    }
    const s2: NodeRow = {
      ...row('s2'),
      name: 'ig_post_nara.kota_sabtu_12-12-2026_02.mp4',
      mimeType: 'video/mp4',
      size: '900000',
      createdTime: '2026-12-12T10:00:01Z',
    }
    const s3: NodeRow = {
      ...row('s3'),
      name: 'ig_post_nara.kota_sabtu_12-12-2026_03.jpg',
      size: '3000000',
      imageMediaMetadata: { width: 1080, height: 1350 },
      createdTime: '2026-12-12T10:00:02Z',
    }
    const dup1: NodeRow = { ...s1, id: 'dup1', createdTime: '2026-12-12T10:05:00Z' }
    const res = assemble([s3, s2, s1, dup1])
    expect(res.posts).toHaveLength(2)
    expect(res.posts[0].assets.map((a) => a.id)).toEqual(['s1', 's2', 's3'])
    expect(res.posts[0].channel.avatarAsset?.id).toBe('dup1')
    expect(res.review).toHaveLength(0)
  })
  it('tolak tanggal tanpa zona, indeks ganda, key asing dan ukuran lebih', () => {
    for (const v of [
      { ...seed, assets: [seed.assets[0], seed.assets[0]] },
      { ...seed, savedAt: '2026-01-01T09:00:00' },
      { ...seed, script: 'x' },
      { ...seed, schemaVersion: 2 },
    ])
      expect(parseMetadata(JSON.stringify(v))).toBeUndefined()
    expect(parseMetadata(' '.repeat(262145))).toBeUndefined()
  })
  it('metadata terlambat, pengalihan, urutan dan album parsial', () => {
    const files = [row('first'), row('second')]
    const previous = assemble(files)
    expect(previous.posts).toHaveLength(2)
    const late = assemble([...files, sidecar], previous.routes)
    expect(late.posts).toHaveLength(1)
    expect(late.posts[0].assets.map((a) => a.id)).toEqual(['first', 'second'])
    expect(late.posts[0].caption).toBe(seed.caption)
    expect(Object.keys(late.aliases)).toHaveLength(2)
    expect(mergeMarks([{ saved: true }, { favorite: true }])).toMatchObject({ favorite: true, saved: true })
    expect(assemble([files[0], sidecar]).posts[0].missing).toBe(1)
  })
  it('penyusunan bertahap sama dengan sekaligus', async () => {
    const files = [sidecar, ...Array.from({ length: 700 }, (_, i) => row('f' + i)), row('first')]
    const whole = assemble(files)
    const soft = await assembleSoftly(files, new Map(whole.routes))
    expect(soft).toEqual(whole)
    expect(soft.posts.length).toBeGreaterThan(700)
  })
  it('arsip lebih besar dari satu potongan diganti tanpa sisa', async () => {
    const db = await database(scope('potongan'))
    const { posts } = assemble(Array.from({ length: 350 }, (_, i) => row('f' + i)))
    await replacePosts(db, posts)
    expect(await db.count('posts')).toBe(350)
    const next = posts.slice(120).map((p, i) => (i % 50 ? p : { ...p, caption: 'baru', saved: seed.savedAt }))
    const extra = assemble([row('tambahan')]).posts
    await replacePosts(db, [...next, ...extra])
    const ids = [...next, ...extra].map((p) => p.id).sort()
    expect((await db.getAllKeys('posts')).sort()).toEqual(ids)
    expect((await db.getAll('search')).map((r) => r.id).sort()).toEqual(ids)
    expect((await db.getAll('posts')).filter((p) => p.caption === 'baru')).toHaveLength(5)
    db.close()
  })
  it('tanda pindah bersama postingan yang digabung, urutan Koleksi mengikuti waktu ditandai', async () => {
    const db = await database(scope('tanda'))
    const { posts } = assemble(Array.from({ length: 5 }, (_, i) => row('f' + i)))
    await replacePosts(db, posts)
    const [a, b] = posts
    await db.put('marks', { favorite: true, favoriteAt: 5 }, a.id)
    await db.put('marks', { saved: true, seen: 9 }, b.id)
    await replacePosts(db, posts.slice(1), { [a.id]: b.id })
    expect(await db.get('marks', a.id)).toBeUndefined()
    expect(await db.get('marks', b.id)).toMatchObject({ favorite: true, favoriteAt: 5, saved: true, seen: 9 })
    expect([...(await movedIds(db))]).toEqual([[a.id, b.id]])
    // Alias lama yang postingannya ada lagi tidak dipakai.
    await replacePosts(db, posts)
    expect((await movedIds(db)).size).toBe(0)
    const dated = (await page(db, { ids: posts.map((p) => p.id) })).items.map((p) => p.id),
      ids = [dated[4], dated[2], dated[3], dated[1], dated[0]]
    const kept = (await page(db, { ids, pinned: 2 }, undefined, 4)).items.map((p) => p.id)
    expect(kept).toEqual([dated[4], dated[2], dated[0], dated[1]])
    db.close()
  })
  it('tolak parent, ruang dan tipe yang bertentangan', () => {
    for (const other of [
      { ...row('first'), roots: ['other'] },
      { ...row('first'), parents: ['other'] },
      { ...row('first'), name: 'other.png', mimeType: 'image/png' },
    ]) {
      const result = assemble([row('second'), other, sidecar])
      expect(result.review).toContain('meta')
      expect(result.posts.some((p) => p.assets.length > 1)).toBe(false)
    }
  })
})
describe('D03–06 · simulator perubahan', () => {
  const root: FileRow = { id: 'root', name: 'uji', mimeType: folder }
  it('halaman kosong, crash, perubahan ganda, rename dan kehilangan akses', async () => {
    const db = await database(scope('sim'))
    let fail = true,
      changed = false,
      dirty = false
    const api: Reader = {
      start: async () => (changed ? 'v2' : 'v1'),
      file: async () => root,
      metadata: async () => '',
      list: async (_, token) => {
        if (!token)
          return {
            files: changed ? [{ ...file('a'), name: 'baru.jpg' }, file('d')] : [file('a'), file('b')],
            nextPageToken: 'p2',
          }
        if (token === 'p2') return { files: [], nextPageToken: 'p3' }
        if (fail) {
          fail = false
          throw Error('simulasi crash')
        }
        return { files: [file('c')] }
      },
      changes: async () => {
        const changes = dirty
          ? [
              { fileId: 'b', removed: true },
              { fileId: 'b', removed: true },
              { fileId: 'a', file: { ...file('a'), name: 'baru.jpg' } },
              { fileId: 'd', file: file('d') },
            ]
          : [{ fileId: 'outside', file: file('outside', 'elsewhere') }]
        dirty = false
        return { changes, newStartPageToken: changed ? 'v2' : 'v1' }
      },
    }
    const run = () => scan(db, api, ['root'], new AbortController().signal, () => {})
    await expect(run()).rejects.toThrow('simulasi crash')
    expect(await db.get('sync', 'pending')).toBeTruthy()
    expect((await run()).nodes.map((n) => n.id).sort()).toEqual(['a', 'b', 'c', 'root'])
    changed = true
    dirty = true
    const result = await run()
    expect(result.nodes.map((n) => n.id).sort()).toEqual(['a', 'c', 'd', 'root'])
    expect(result.nodes.find((n) => n.id === 'a')?.name).toBe('baru.jpg')
    expect((await run()).unchanged).toBe(true)
    expect(await db.get('sync', 'pending')).toBeUndefined()
    expect(await db.get('nodes', 'outside')).toBeUndefined()
    await closeDB(db, true)
  })
  it('unggahan yang terus berjalan tidak membatalkan pemindaian', async () => {
    const db = await database(scope('unggah'))
    let n = 0,
      lists = 0,
      extra: { fileId: string; removed?: boolean; file?: FileRow }[] = []
    const api: Reader = {
      start: async () => String(n),
      file: async () => root,
      metadata: async () => '',
      list: async () => {
        lists++
        return { files: [file('lama')] }
      },
      // Selalu ada satu file baru, dan foldernya ikut tercatat berubah.
      changes: async () => {
        const id = 'baru' + ++n
        return {
          changes: [{ fileId: 'root', file: root }, { fileId: id, file: file(id) }, ...extra],
          newStartPageToken: String(n),
        }
      },
    }
    const ids = async () =>
      (await scan(db, api, ['root'], new AbortController().signal, () => {})).nodes.map((x) => x.id).sort()
    expect(await ids()).toEqual(['baru1', 'lama', 'root'])
    expect(await ids()).toEqual(['baru1', 'baru2', 'lama', 'root'])
    expect(lists).toBe(1)
    // Folder baru tetap memicu pembacaan ulang.
    extra = [{ fileId: 'sub', file: { ...root, id: 'sub', parents: ['root'] } }]
    await expect(ids()).rejects.toThrow('sedang berubah')
    expect(lists).toBe(4)
    await closeDB(db, true)
  })
  it('D08 · izin sebagian tetap menerima unggahan lain dan akses diperiksa ulang otomatis', async () => {
    const db = await database(scope('parsial'))
    const clock = vi.spyOn(Date, 'now').mockReturnValue(100000)
    let lists = 0
    const api: Reader = {
      start: async () => 'awal',
      file: async () => root,
      metadata: async () => '',
      list: async () => {
        lists++
        return {
          files:
            lists === 1
              ? [file('lama'), { ...file('terbatas'), capabilities: { canDownload: false } }]
              : [file('lama'), file('terbatas'), file('baru')],
        }
      },
      changes: async (cursor) => ({
        changes: cursor === 'pertama' ? [{ fileId: 'baru', file: file('baru') }] : [],
        newStartPageToken: cursor === 'awal' ? 'pertama' : 'lanjut',
      }),
    }
    const run = () => scan(db, api, ['root'], new AbortController().signal, () => {})
    try {
      expect((await run()).limited).toBe(true)
      clock.mockReturnValue(130000)
      const second = await run()
      expect(second.nodes.map((n) => n.id).sort()).toEqual(['baru', 'lama', 'root'])
      expect(second.limited).toBe(true)
      expect((await run()).limited).toBe(true)
      expect(lists).toBe(1)
      clock.mockReturnValue(400000)
      expect((await run()).limited).toBe(false)
      expect(lists).toBe(2)
      expect(await db.get('nodes', 'terbatas')).toBeTruthy()
    } finally {
      clock.mockRestore()
      await closeDB(db, true)
    }
  })
  it('D08 · penanda perubahan yang berulang pulih tanpa perintah bangun ulang', async () => {
    const db = await database(scope('penanda'))
    let lists = 0
    const api: Reader = {
      start: async () => 'awal',
      file: async () => root,
      metadata: async () => '',
      list: async () => ({ files: ++lists === 1 ? [file('lama')] : [file('lama'), file('baru')] }),
      changes: async (cursor) =>
        cursor === 'rusak'
          ? { changes: [], nextPageToken: 'rusak' }
          : { changes: [], newStartPageToken: lists === 1 ? 'rusak' : 'sehat' },
    }
    const run = () => scan(db, api, ['root'], new AbortController().signal, () => {})
    try {
      expect((await run()).cursor).toBe('rusak')
      expect((await run()).cursor).toBe('sehat')
      expect(await db.get('nodes', 'baru')).toBeTruthy()
      expect((await run()).unchanged).toBe(true)
      expect(lists).toBe(2)
    } finally {
      await closeDB(db, true)
    }
  })
  it('akar bertumpuk, pindah folder, respons parsial dan pembatalan', async () => {
    const db = await database(scope('multi'))
    const abort = new AbortController()
    const api: Reader = {
      start: async () => '0',
      file: async (id) => ({ ...root, id }),
      metadata: async () => '',
      list: async () => ({ files: [{ ...file('file'), parents: ['first', 'second'] }] }),
      changes: async () => ({ changes: [], newStartPageToken: '1' }),
    }
    const run = () => scan(db, api, ['first', 'second'], abort.signal, () => {}, true)
    expect((await run()).nodes.find((n) => n.id === 'file')?.roots).toHaveLength(2)
    api.list = async (parent) => (parent === 'first' ? { files: [] } : { files: [file('file', 'second')] })
    expect((await run()).nodes.find((n) => n.id === 'file')?.roots).toEqual(['second'])
    api.list = async () => ({ files: [], incompleteSearch: true })
    await expect(run()).rejects.toThrow('belum lengkap')
    expect(await db.get('nodes', 'file')).toBeTruthy()
    api.list = async () => {
      throw new ApiError(403, 'terbatas')
    }
    expect((await run()).limited).toBe(true)
    expect(await db.get('nodes', 'file')).toBeUndefined()
    api.list = async () => {
      abort.abort()
      return { files: [file('late', 'first')] }
    }
    await expect(run()).rejects.toThrow()
    expect(await db.get('nodes', 'late')).toBeUndefined()
    await closeDB(db, true)
  })
  it.each([401, 403, 404, 429, 500])('status HTTP %i dan pembatasan retry', async (status) => {
    vi.useFakeTimers()
    vi.stubGlobal('window', new EventTarget())
    const fetch = vi.fn(async () => new Response('{}', { status }))
    vi.stubGlobal('fetch', fetch)
    const api = apiClient('test', new AbortController().signal, Date.now() + 300000)
    const check = expect(api.api.file('valid')).rejects.toMatchObject({ status })
    await vi.runAllTimersAsync()
    await check
    expect(fetch).toHaveBeenCalledTimes(status === 429 || status >= 500 ? 5 : 1)
    expect(fetch).toHaveBeenCalledWith(
      expect.any(URL),
      expect.objectContaining({ method: 'GET', cache: 'no-store' }),
    )
  })
})
it('F03 · satu lingkaran Story per profil', () => {
  const base = fixture().find((p) => p.kind === 'story')!
  const story = (id: string, channel: string, handle: string, saved: string): Post => ({
    ...base,
    id,
    saved,
    channel: { ...base.channel, id: channel, handle },
  })
  const items = [
    story('a4', 'a', 'nara', '2026-12-12T05:00:00Z'),
    story('b1', 'b', 'bima', '2026-12-12T04:00:00Z'),
    story('a3', 'a', 'nara', '2026-12-12T03:00:00Z'),
    story('a2', 'a2', 'Nara', '2026-12-11T03:00:00Z'),
    story('c1', 'c', 'nara.dua', '2026-12-10T03:00:00Z'),
    story('a1', 'a', 'nara', '2026-12-09T03:00:00Z'),
  ]
  const ids = (groups: string[][], seen: string[] = []) =>
    storyRings(items, groups, (p) => seen.includes(p.id)).map((r) => r.p.id + (r.seen ? '*' : ''))
  // Hari berbeda dan akun yang sama dari folder lain tetap satu lingkaran.
  expect(ids([])).toEqual(['a3', 'b1', 'c1'])
  expect(ids([], ['a3'])).toEqual(['a4', 'b1', 'c1'])
  expect(ids([], ['a3', 'a4'])).toEqual(['b1', 'c1', 'a3*'])
  expect(ids([['b', 'c']])).toEqual(['a3', 'b1'])
})
it('V01 · urutan acak murni, pembuka berganti', () => {
  const ids = ['a', 'b', 'c', 'd', 'e']
  for (let i = 0; i < 50; i++) {
    expect(shuffle(ids).sort()).toEqual(ids)
    expect(shuffle(ids, 'c')[0]).not.toBe('c')
  }
  // Setiap posisi awal punya peluang yang sama.
  const first: Record<string, number> = {}
  for (let i = 0; i < 5000; i++) {
    const [id] = shuffle(ids)
    first[id] = (first[id] ?? 0) + 1
  }
  for (const id of ids) expect(Math.abs(first[id] - 1000)).toBeLessThan(200)
  expect(shuffle(['x'], 'x')).toEqual(['x'])
})
describe('V02 V03 · batas byte dan Range', () => {
  it('rentang awal, suffix, terbuka dan tidak valid', () => {
    expect(rangeFor('bytes=0-1', 100)).toEqual({ start: 0, end: 1 })
    expect(rangeFor('bytes=50-', 100)).toEqual({ start: 50, end: 99 })
    expect(rangeFor('bytes=-2', 100)).toEqual({ start: 98, end: 99 })
    for (const h of ['bytes=100-', 'bytes=1-0', 'bytes=0-1,4-7', 'bytes=-0'])
      expect(rangeFor(h, 100)).toBeUndefined()
    const valid = new Response('AB', {
      status: 206,
      headers: { 'Content-Range': 'bytes 0-1/100', 'Content-Type': 'video/mp4', 'Content-Length': '2' },
    })
    expect(validateRange(valid, 'bytes=0-1', 100, 'video/mp4')).toBe(true)
    expect(validateRange(valid, 'bytes=1-2', 100, 'video/mp4')).toBe(false)
    expect(validateRange(new Response('AB'), 'bytes=0-1', 100, 'video/mp4')).toBe(false)
  })
  it('ukuran palsu, SVG dan pemutusan', async () => {
    expect(byteCount('9999999999999999999')).toBeUndefined()
    expect(sniff(new TextEncoder().encode('<svg/>'), 'image/png')).toBe(false)
    await expect(boundedBytes(new Response('XYZ'), 2)).rejects.toThrow()
    await expect(boundedBytes(new Response('X'), 2)).rejects.toThrow()
  })
})
