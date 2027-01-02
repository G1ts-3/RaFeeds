import { expect, it, afterEach, vi } from 'vitest'
import { mp4Body } from '../../src/media/largeMp4'
import { rangeFor } from '../../src/media/limits'

afterEach(() => vi.unstubAllGlobals())
const size = 9 * 2 ** 30
const part = 16 * 1024 * 1024
const address = (from: number, length: number) => '/media/movie?from=' + from + '&length=' + length
const response = (bytes: number, length = bytes) =>
  new Response(new Uint8Array(bytes), {
    headers: {
      'Content-Length': String(length),
      'Content-Type': 'application/octet-stream',
    },
  })
it('V02 · rentang 64 bit diteruskan bertahap sampai byte terakhir', async () => {
  const start = size - part - 3
  expect(rangeFor('bytes=' + start + '-', size)).toEqual({ start, end: size - 1 })
  expect(rangeFor('bytes=-3', size)).toEqual({ start: size - 3, end: size - 1 })
  expect(rangeFor('bytes=' + size + '-', size)).toBeUndefined()
  const requests: string[] = []
  vi.stubGlobal('fetch', async (url: string) => {
    requests.push(url)
    return response(requests.length === 1 ? part : 3)
  })
  const reader = mp4Body(address, start, size - 1, new AbortController().signal, () => true).getReader()
  expect((await reader.read()).value?.length).toBe(part)
  expect((await reader.read()).value?.length).toBe(3)
  expect((await reader.read()).done).toBe(true)
  expect(requests).toEqual([address(start, part), address(size - 3, 3)])
})
it('V03 · tolak panjang salah dan akses yang sudah hilang', async () => {
  const fetch = vi.fn(async () => response(3, 4))
  vi.stubGlobal('fetch', fetch)
  const signal = new AbortController().signal
  await expect(
    mp4Body(address, size - 3, size - 1, signal, () => true)
      .getReader()
      .read(),
  ).rejects.toThrow('tidak sesuai')
  await expect(
    mp4Body(address, size - 3, size - 1, signal, () => false)
      .getReader()
      .read(),
  ).rejects.toThrow('Akses')
  expect(fetch).toHaveBeenCalledTimes(1)
})
it('V02 · seek membatalkan permintaan potongan yang belum selesai', async () => {
  let pending: AbortSignal | undefined
  vi.stubGlobal('fetch', async (_url: string, init: RequestInit) => {
    pending = init.signal!
    return new Promise<Response>((_, reject) =>
      pending!.addEventListener('abort', () => reject(pending!.reason)),
    )
  })
  const reader = mp4Body(address, 0, size - 1, new AbortController().signal, () => true).getReader()
  const read = reader.read()
  await vi.waitFor(() => expect(pending).toBeDefined())
  await reader.cancel()
  expect(pending?.aborted).toBe(true)
  expect((await read).done).toBe(true)
})
