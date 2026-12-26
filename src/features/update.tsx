import { useCallback, useEffect, useState } from 'react'
import { Download, RefreshCw } from 'lucide-react'
type Check = {
  status: 'ok' | 'none' | 'limited' | 'network'
  current?: string
  latest?: string
  newer?: boolean
  size?: number
  notes?: string
}
type Progress = { state: 'idle' | 'loading' | 'ready' | 'network' | 'invalid'; done: number; total: number }
async function ask<T>(path: string): Promise<T> {
  const res = await fetch('/update/' + path, { cache: 'no-store' })
  if (!res.ok) throw Error('update')
  return (await res.json()) as T
}
const install = () => ask<{ result: 'opened' | 'permission' | 'missing' }>('install')
/** Cek dan pasang rilis GitHub terbaru dari dalam aplikasi Android. */
export function Update() {
  const [info, setInfo] = useState<Check>(),
    [checking, setChecking] = useState(true),
    [progress, setProgress] = useState<Progress>(),
    [hint, setHint] = useState('')
  const check = useCallback(async () => {
    setChecking(true)
    setHint('')
    try {
      setInfo(await ask<Check>('check'))
      setProgress(await ask<Progress>('state'))
    } catch {
      setInfo((i) => ({ current: i?.current, status: 'network' }))
    } finally {
      setChecking(false)
    }
  }, [])
  useEffect(() => void check(), [check])
  const open = useCallback(async () => {
    const { result } = await install().catch(() => ({ result: 'missing' as const }))
    setHint(
      result === 'permission'
        ? 'Izinkan RaFeeds memasang aplikasi, lalu kembali ke sini.'
        : result === 'missing'
          ? 'Pemasang tidak bisa dibuka. Unduh ulang pembaruannya.'
          : '',
    )
    if (result === 'missing') setProgress(undefined)
  }, [])
  // Petunjuk izin tidak berlaku lagi setelah kembali dari halaman izin atau pemasang.
  useEffect(() => {
    const back = () => !document.hidden && setHint('')
    document.addEventListener('visibilitychange', back)
    return () => document.removeEventListener('visibilitychange', back)
  }, [])
  const loading = progress?.state === 'loading'
  useEffect(() => {
    if (!loading) return
    const timer = setInterval(async () => {
      const next = await ask<Progress>('state').catch(() => undefined)
      if (!next) return
      setProgress(next)
      if (next.state === 'ready') void open()
    }, 400)
    return () => clearInterval(timer)
  }, [loading, open])
  const percent = progress?.total ? Math.floor((progress.done / progress.total) * 100) : 0
  const message =
    hint ||
    (progress?.state === 'network'
      ? 'Unduhan terputus. Coba lagi.'
      : progress?.state === 'invalid'
        ? 'Berkas pembaruan tidak cocok dengan aplikasi ini, jadi tidak dipasang.'
        : checking
          ? 'Mengecek pembaruan…'
          : info?.status === 'network'
            ? 'GitHub tidak terjangkau. Periksa internet lalu coba lagi.'
            : info?.status === 'limited'
              ? 'Terlalu sering mengecek. Coba lagi nanti.'
              : info?.newer
                ? 'Versi ' + info.latest + ' tersedia.'
                : info
                  ? 'Kamu sudah memakai versi terbaru.'
                  : '')
  return (
    <>
      <h2>Pembaruan aplikasi</h2>
      <small>Versi terpasang {info?.current ?? '…'}</small>
      <p role="status">{message}</p>
      {info?.newer && (
        <>
          {info.notes && (
            <details>
              <summary>Yang baru di {info.latest}</summary>
              <p className="notes">{info.notes.replace(/^#+\s*/gm, '').replace(/\*\*|`/g, '')}</p>
            </details>
          )}
          {loading ? (
            <progress max={100} value={percent} aria-label="Mengunduh pembaruan" />
          ) : (
            <button
              className="primary"
              onClick={() => {
                setHint('')
                if (progress?.state === 'ready') void open()
                else
                  void ask<Progress>('download').then(setProgress, () =>
                    setHint('Pembaruan belum bisa diunduh. Coba lagi.'),
                  )
              }}
            >
              <Download size={18} />
              {progress?.state === 'ready'
                ? 'Pasang ' + info.latest
                : 'Update sekarang' +
                  (info.size ? ' · ' + (info.size / 1048576).toFixed(1).replace('.', ',') + ' MB' : '')}
            </button>
          )}
          {loading && <small>{percent}%</small>}
        </>
      )}
      {!loading && (
        <button className="action" disabled={checking} onClick={() => void check()}>
          <RefreshCw size={18} />
          Cek update
        </button>
      )}
    </>
  )
}
