import { clientsClaim, setCacheNameDetails } from 'workbox-core'
import { precacheAndRoute, createHandlerBoundToURL, type PrecacheEntry } from 'workbox-precaching'
import { NavigationRoute, registerRoute } from 'workbox-routing'
declare const self: ServiceWorkerGlobalScope & { __WB_MANIFEST: PrecacheEntry[] }
setCacheNameDetails({ prefix: 'rafeeds' })
clientsClaim()
precacheAndRoute(self.__WB_MANIFEST, { ignoreURLParametersMatching: [] })
registerRoute(
  new NavigationRoute(createHandlerBoundToURL('/index.html'), {
    allowlist: [
      /^\/(?:$|(?:mulai|privasi|pengaturan|jelajah|video|koleksi|post|kreator|story|live)(?:[/?]|$))/,
    ],
  }),
)
self.addEventListener('message', (e) => {
  if (e.data?.type === 'SKIP_WAITING') e.waitUntil(self.skipWaiting())
})
