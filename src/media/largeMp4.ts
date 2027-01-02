import type { Lease } from '../domain/model'
import worker from '../pwa/video-worker.ts?worker&url'
import { rangeFor } from './limits'

// WebView memeriksa Range terhadap InputStream.available() (int). Alirkan potongan
// kecil tanpa header Range melalui jembatan yang sudah dipakai TS/FLV.
const chunk = 16 * 1024 * 1024
type Address = (from: number, length: number) => string

export function mp4Body(
  address: Address,
  start: number,
  end: number,
  life: AbortSignal,
  valid: () => boolean,
) {
  const request = new AbortController()
  const signal = AbortSignal.any([life, request.signal])
  let at = start,
    until = start
  let reader: ReadableStreamDefaultReader<Uint8Array> | undefined
  return new ReadableStream<Uint8Array>({
    async pull(stream) {
      try {
        signal.throwIfAborted()
        if (!valid()) throw Error('Akses atau versi video berubah.')
        if (!reader) {
          const length = Math.min(chunk, end + 1 - at)
          until = at + length
          const res = await fetch(address(at, length), { signal, cache: 'no-store', redirect: 'error' })
          if (
            res.status !== 200 ||
            !res.body ||
            Number(res.headers.get('content-length')) !== length ||
            res.headers.get('content-type')?.split(';')[0] !== 'application/octet-stream'
          ) {
            await res.body?.cancel()
            throw Error('Potongan video tidak sesuai.')
          }
          reader = res.body.getReader()
        }
        const { done, value } = await reader.read()
        if (done || !value.length || at + value.length > until) throw Error('Panjang potongan video berubah.')
        at += value.length
        stream.enqueue(value)
        if (at === until) {
          await reader.cancel()
          reader = undefined
        }
        if (at > end) stream.close()
      } catch (error) {
        request.abort()
        throw error
      }
    },
    cancel() {
      request.abort()
      return reader?.cancel().catch(() => {})
    },
  })
}

async function control() {
  const sw = navigator.serviceWorker
  if (!sw) throw Error()
  const url = new URL(worker, location.href).href
  if (sw.controller?.scriptURL === url) return
  await sw.register(url, { scope: '/' })
  if (sw.controller?.scriptURL === url) return
  await new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => {
      sw.removeEventListener('controllerchange', ready)
      reject(Error())
    }, 10000)
    function ready() {
      if (sw.controller?.scriptURL !== url) return
      clearTimeout(timer)
      sw.removeEventListener('controllerchange', ready)
      resolve()
    }
    sw.addEventListener('controllerchange', ready)
  })
}

/** Satu alamat lokal per pemutar. Hanya halaman pemilik yang tahu file Drive dan masa aksesnya. */
export async function largeMp4(
  address: Address,
  size: number,
  signal: AbortSignal,
  valid: () => boolean,
): Promise<Lease> {
  signal.throwIfAborted()
  await control().catch(() => {
    throw Error('Pemutar video besar belum tersedia. Coba perbarui Android System WebView.')
  })
  signal.throwIfAborted()
  const src = '/__video/' + crypto.randomUUID()
  const stop = new AbortController()
  const life = AbortSignal.any([signal, stop.signal])
  const receive = (e: MessageEvent) => {
    if (
      e.origin !== location.origin ||
      e.source !== navigator.serviceWorker.controller ||
      e.data?.path !== src ||
      !e.ports[0] ||
      life.aborted
    )
      return
    const port = e.ports[0]
    const range = e.data.range
    const span =
      range === null ? { start: 0, end: size - 1 } : typeof range === 'string' && rangeFor(range, size)
    const headers: Record<string, string> = {
      'Content-Type': 'video/mp4',
      'Accept-Ranges': 'bytes',
      'Cache-Control': 'private, no-store',
    }
    if (!span) {
      headers['Content-Range'] = 'bytes */' + size
      port.postMessage({ status: 416, headers })
    } else {
      const { start, end } = span
      headers['Content-Length'] = String(end - start + 1)
      if (range) headers['Content-Range'] = 'bytes ' + start + '-' + end + '/' + size
      const body = e.data.head ? null : mp4Body(address, start, end, life, valid)
      port.postMessage({ status: range ? 206 : 200, headers, body }, body ? [body] : [])
    }
    port.close()
  }
  navigator.serviceWorker.addEventListener('message', receive, { signal: life })
  return { src, dispose: () => stop.abort() }
}
