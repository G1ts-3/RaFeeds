export const maxMedia = 8 * 1024 * 1024
export function byteCount(size?: string) {
  if (!size || !/^\d+$/.test(size) || !Number.isSafeInteger(Number(size)) || Number(size) <= 0) return
  return Number(size)
}
export function rangeFor(header: string, size: number) {
  const m = /^bytes=(\d*)-(\d*)$/.exec(header)
  if (!m || (!m[1] && !m[2]) || !Number.isSafeInteger(size) || size <= 0) return
  const start = m[1] ? Number(m[1]) : Math.max(0, size - Number(m[2]))
  const end = m[1] && m[2] ? Math.min(size - 1, Number(m[2])) : size - 1
  if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start > end || start >= size) return
  return { start, end }
}
export function validateRange(r: Response, header: string, size: number, mime: string) {
  const range = rangeFor(header, size)
  return (
    !!range &&
    r.status === 206 &&
    r.headers.get('content-range') === 'bytes ' + range.start + '-' + range.end + '/' + size &&
    r.headers.get('content-type')?.split(';')[0] === mime &&
    Number(r.headers.get('content-length')) === range.end - range.start + 1
  )
}
export async function boundedBytes(r: Response, size: number) {
  const reader = r.body?.getReader()
  if (!reader || size > maxMedia || size <= 0 || Number(r.headers.get('content-length')) > size) {
    await r.body?.cancel()
    throw Error('Ukuran media tidak sesuai.')
  }
  const buffer = new Uint8Array(size)
  let offset = 0
  try {
    while (true) {
      const { value, done } = await reader.read()
      if (done) break
      if (offset + value.length > size) throw Error('Ukuran media melebihi batas.')
      buffer.set(value, offset)
      offset += value.length
    }
    if (offset !== size) throw Error('Unduhan belum lengkap.')
    return buffer
  } finally {
    await reader.cancel().catch(() => {})
  }
}
export function sniff(bytes: Uint8Array, mime: string) {
  const head = new TextDecoder('latin1').decode(bytes.slice(0, 32))
  switch (mime) {
    case 'image/jpeg':
      return bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255
    case 'image/png':
      return bytes[0] === 137 && head.slice(1, 4) === 'PNG'
    case 'image/gif':
      return /^GIF8[79]a/.test(head)
    case 'image/webp':
      return head.startsWith('RIFF') && head.slice(8, 12) === 'WEBP'
    case 'video/webm':
      return [26, 69, 223, 163].every((v, i) => bytes[i] === v)
    case 'image/avif':
    case 'image/heic':
    case 'video/mp4':
    case 'video/quicktime':
      return head.slice(4, 8) === 'ftyp'
    case 'audio/mp4':
    case 'audio/x-m4a':
    case 'audio/mpeg':
      return head.slice(4, 8) === 'ftyp' || head.startsWith('ID3') || (bytes[0] === 255 && bytes[1] >= 224)
    default:
      return false
  }
}
