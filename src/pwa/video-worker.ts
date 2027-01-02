// Khusus WebView Android. Tidak menyimpan media, kredensial, atau daftar file.
export {}
declare const self: ServiceWorkerGlobalScope
self.addEventListener('install', (e) => e.waitUntil(self.skipWaiting()))
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()))

async function serve(e: FetchEvent, path: string) {
  const req = e.request
  if (!e.clientId || req.destination !== 'video' || !['GET', 'HEAD'].includes(req.method))
    return new Response(null, { status: 403 })
  const client = await self.clients.get(e.clientId)
  if (!client || client.type !== 'window') return new Response(null, { status: 403 })
  const { port1, port2 } = new MessageChannel()
  return new Promise<Response>((resolve) => {
    const timeout = setTimeout(() => {
      port1.close()
      resolve(new Response(null, { status: 410 }))
    }, 5000)
    port1.onmessage = ({ data }) => {
      clearTimeout(timeout)
      port1.close()
      resolve(new Response(data.body, { status: data.status, headers: data.headers }))
    }
    client.postMessage({ path, range: req.headers.get('range'), head: req.method === 'HEAD' }, [port2])
  })
}
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url)
  if (url.origin === self.location.origin && /^\/__video\/[a-f0-9-]{36}$/.test(url.pathname))
    e.respondWith(serve(e, url.pathname))
})
