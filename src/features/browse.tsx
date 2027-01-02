import { useId, useMemo, useRef, useState, type ReactNode } from 'react'
import { useArrived } from '../ui/swipe'
import { useOverlay } from '../ui/overlay'
import { makeFace } from '../ui/media'
import { Link, useLocation } from 'react-router'
import {
  Search,
  SlidersHorizontal,
  Grid3X3,
  Rows3,
  Link2,
  Unlink,
  Heart,
  Bookmark,
  History,
  Trash2,
  Globe2,
  UserRound,
  CalendarDays,
  FolderOpen,
  Camera,
  ChevronsUpDown,
} from 'lucide-react'
import { type Filter, type Channel, channelLabel, normalized, platforms } from '../domain/model'
import { useMarks, usePost, useRemember, useRows, useSession, isDrive } from '../app/session'
import { Avatar, Dialog, Header, Empty, Pager, PlatformLabel, RefreshButton } from '../ui/common'
import { Picture } from '../ui/media'
import { Card, Continue, Grid, useClips } from './feed'
function Types({ active, set, types }: { active?: string; set: (type: string) => void; types?: string[] }) {
  return (
    <div className="tabs">
      {['', 'Foto', 'Video', 'Story', 'Live', 'Audio']
        .filter((t) => !t || !types || types.includes(t) || t === active)
        .map((t) => (
          <button key={t} aria-pressed={(active || '') === t} onClick={() => set(t)}>
            {t || 'Semua'}
          </button>
        ))}
    </div>
  )
}
function FilterRow({
  id,
  icon,
  label,
  children,
}: {
  id: string
  icon: ReactNode
  label: string
  children: ReactNode
}) {
  return (
    <div className="filterRow">
      <label htmlFor={id}>
        <i className="filterIcon" aria-hidden="true">
          {icon}
        </i>
        {label}
      </label>
      {children}
    </div>
  )
}
function ExploreFilters({ close, children }: { close: () => void; children: ReactNode }) {
  const back = useOverlay(close)
  return (
    <Dialog title="Filter Jelajah" close={() => back()} variant="filter">
      {children}
    </Dialog>
  )
}
export function Explore() {
  const { channels, source, mix, order, setOrder } = useSession(),
    location = useLocation()
  const [filter, apply] = useRemember<Filter>(
    'filters',
    location.state?.channel ? { channels: [location.state.channel] } : {},
  )
  const [show, setShow] = useState(false),
    // Hasil pencarian teks lebih mudah dibaca urut tanggal.
    sort = filter.q && order === 'acak' ? 'baru' : order,
    way = useMemo(() => ({ order: sort, stamp: mix.explore }), [sort, mix.explore]),
    rows = useRows(filter, 18, way)
  // Postingan langsung dibuka di pemutar gulir, dengan urutan dan filter yang sedang dipakai.
  const reel = useMemo(
    () => ({ filter, mix: way, count: rows.count, title: 'Jelajah' }),
    [filter, way, rows.count],
  )
  const arrived = useArrived()
  const query = normalized(filter.q ?? '')
  const people = channels.filter(
    (c) =>
      (!filter.channels || filter.channels.includes(c.id)) &&
      (!filter.platform || filter.platform === c.platform) &&
      (!query || normalized(c.name + ' @' + c.handle).includes(query)),
  )
  const filterId = useId(),
    typedFilter = useRef(false)
  const finishControl = (el: HTMLElement) => {
    const typing = typedFilter.current
    typedFilter.current = false
    const dlg = el.closest('dialog')
    if (typing || dlg?.hasAttribute('data-kb')) return
    // Setelah memilih tanggal/opsi lewat sentuhan atau klik, lepaskan fokus agar tepi fokus tidak tertinggal.
    if (dlg instanceof HTMLElement) dlg.focus({ preventScroll: true })
    else el.blur()
  }
  const patch = (v: Filter) => apply({ ...filter, ...v })
  return (
    <>
      <Header title="Jelajah">
        <RefreshButton where="explore" />
        <button
          aria-label="Filter"
          className="icon"
          aria-haspopup="dialog"
          aria-expanded={show}
          onClick={() => setShow(true)}
        >
          <SlidersHorizontal />
        </button>
      </Header>
      <div className="pad">
        <label className="search">
          <Search size={20} />
          <input
            type="search"
            value={filter.q ?? ''}
            placeholder="Cari kreator, caption, atau tanggal"
            aria-label="Cari arsip"
            maxLength={128}
            onChange={(e) => patch({ q: e.target.value })}
          />
        </label>
        {show && (
          <ExploreFilters close={() => setShow(false)}>
            <div
              className="filterFields"
              onPointerDownCapture={() => {
                typedFilter.current = false
              }}
              onKeyDownCapture={(e) => {
                if (e.key !== 'Escape' && !e.metaKey && !e.ctrlKey && !e.altKey) typedFilter.current = true
              }}
            >
              <div className="filterGroup">
                <FilterRow id={`${filterId}-platform`} icon={<Globe2 />} label="Platform">
                  <span className="iosSelectWrap" data-active={!!filter.platform}>
                    <select
                      id={`${filterId}-platform`}
                      value={filter.platform ?? ''}
                      onChange={(e) => {
                        patch({ platform: e.target.value })
                        finishControl(e.currentTarget)
                      }}
                    >
                      <option value="">Semua platform</option>
                      {Object.entries(platforms).map(([k, n]) => (
                        <option key={k} value={k}>
                          {n}
                        </option>
                      ))}
                    </select>
                    <ChevronsUpDown className="iosChevron" aria-hidden="true" />
                  </span>
                </FilterRow>
                <FilterRow id={`${filterId}-channel`} icon={<UserRound />} label="Kanal">
                  <span className="iosSelectWrap" data-active={!!filter.channels?.length}>
                    <select
                      id={`${filterId}-channel`}
                      value={filter.channels?.[0] ?? ''}
                      onChange={(e) => {
                        patch({ channels: e.target.value ? [e.target.value] : undefined })
                        finishControl(e.currentTarget)
                      }}
                    >
                      <option value="">Semua kanal</option>
                      {channels.map((c) => (
                        <option key={c.id} value={c.id}>
                          {channelLabel(c)}
                        </option>
                      ))}
                    </select>
                    <ChevronsUpDown className="iosChevron" aria-hidden="true" />
                  </span>
                </FilterRow>
              </div>
              <div className="filterGroup">
                <FilterRow id={`${filterId}-from`} icon={<CalendarDays />} label="Dari">
                  <input
                    id={`${filterId}-from`}
                    type="date"
                    data-active={!!filter.from}
                    value={filter.from ?? ''}
                    onChange={(e) => {
                      patch({ from: e.target.value })
                      finishControl(e.currentTarget)
                    }}
                  />
                </FilterRow>
                <FilterRow id={`${filterId}-to`} icon={<CalendarDays />} label="Sampai">
                  <input
                    id={`${filterId}-to`}
                    type="date"
                    data-active={!!filter.to}
                    value={filter.to ?? ''}
                    onChange={(e) => {
                      patch({ to: e.target.value })
                      finishControl(e.currentTarget)
                    }}
                  />
                </FilterRow>
              </div>
              <div className="filterGroup">
                <FilterRow id={`${filterId}-source`} icon={<FolderOpen />} label="Sumber">
                  <span className="iosSelectWrap" data-active={!!filter.source}>
                    <select
                      id={`${filterId}-source`}
                      value={filter.source ?? ''}
                      onChange={(e) => {
                        patch({ source: e.target.value })
                        finishControl(e.currentTarget)
                      }}
                    >
                      <option value="">Semua sumber</option>
                      <option value={isDrive(source) ? 'drive' : 'demo'}>{source.name}</option>
                    </select>
                    <ChevronsUpDown className="iosChevron" aria-hidden="true" />
                  </span>
                </FilterRow>
              </div>
            </div>
            <button type="button" className="filterReset" onClick={() => apply({})}>
              Reset filter
            </button>
          </ExploreFilters>
        )}
        {filter.channels && !show && (
          <button className="link" onClick={() => apply({})}>
            Reset filter
          </button>
        )}
      </div>
      {people.length > 0 && !filter.type && !filter.from && !filter.to && (
        <div className="stories people">
          {people.slice(0, arrived ? 18 : 7).map((c) => (
            <Link key={c.id} to={'/kreator/' + c.id}>
              <Avatar c={c} size={56} />
              {c.name}
            </Link>
          ))}
        </div>
      )}
      <Types active={filter.type} set={(type) => patch({ type })} />
      <div className="sorts" role="group" aria-label="Urutan">
        {(
          [
            ['acak', 'Acak'],
            ['baru', 'Terbaru'],
            ['lama', 'Terlama'],
          ] as const
        ).map(([value, label]) => (
          <button key={value} aria-pressed={sort === value} onClick={() => setOrder(value)}>
            {label}
          </button>
        ))}
      </div>
      <Grid items={rows.items} reel={reel} />
      <Pager {...rows} />
      {!rows.loading && !rows.items.length && (
        <Empty>
          Belum ada yang cocok.
          <button className="action" onClick={() => apply({})}>
            Reset filter
          </button>
        </Empty>
      )}
    </>
  )
}
function Sample({ c }: { c: Channel }) {
  const { post } = usePost(c.sample)
  return (
    <div className="sample">
      {post && <Picture post={post} tile />}
      <b>{c.name}</b>
      <small>
        <PlatformLabel platform={c.platform} />
        {c.platform !== 'youtube' && ' · @' + c.handle}
      </small>
    </div>
  )
}
export function Profile({ id }: { id: string }) {
  const { channels, prefs, settings, notify } = useSession()
  const group = prefs.groups.find((g) => g.includes(id)) ?? [id]
  const members = group.map((key) => channels.find((c) => c.id === key)).filter((c): c is Channel => !!c)
  const c = members[0]
  const [type, setType] = useRemember('type', ''),
    [channel, setChannel] = useRemember('channel', ''),
    [list, setList] = useRemember('list', false)
  const [face, setFace] = useState(false)
  const [link, setLink] = useState<'merge' | 'split'>(),
    [choice, setChoice] = useState('')
  const options = channels.filter((item) =>
    link === 'merge' ? !group.includes(item.id) : members.includes(item),
  )
  const chosen = options.find((o) => o.id === choice)
  const visible = channel ? members.filter((m) => m.id === channel) : members
  const ids = visible.map((m) => m.id),
    key = ids.join()
  const filter = useMemo(() => ({ channels: key.split(','), type }), [key, type]),
    rows = useRows(filter)
  // Postingan di grid dibuka di pemutar gulir, dengan urutan dan pilihan yang sama.
  const reel = useMemo(() => ({ filter, count: rows.count }), [filter, rows.count]),
    clips = useClips(reel)
  if (!c) return <Empty />
  const shown = members.find((m) => m.id === channel) ?? c
  function confirm() {
    if (!chosen) return
    const union = [...new Set([...group, ...(prefs.groups.find((g) => g.includes(choice)) ?? [choice])])]
    const rest = prefs.groups.filter((g) => !g.some((key) => union.includes(key)))
    const updated = link === 'merge' ? union : group.filter((key) => key !== choice)
    settings({ groups: updated.length > 1 ? [...rest, updated] : rest })
    setLink(undefined)
    setChoice('')
    setChannel('')
    setType('')
    notify(link === 'merge' ? 'Kanal dihubungkan.' : 'Kanal dipisahkan.')
  }
  return (
    <>
      <Header title="Profil" back>
        <RefreshButton />
        <button
          className="icon"
          onClick={() => setList(!list)}
          aria-label={list ? 'Tampilan grid' : 'Tampilan daftar'}
        >
          {list ? <Grid3X3 /> : <Rows3 />}
        </button>
      </Header>
      <div className="profile">
        <button className="face" aria-label="Ganti foto profil" onClick={() => setFace(true)}>
          <Avatar c={shown} size={76} />
          <Camera size={15} />
        </button>
        <div>
          <h2>{c.name}</h2>
          <p>
            {members.reduce((sum, m) => sum + m.count, 0)} arsip · {members.length} kanal
          </p>
        </div>
      </div>
      <div className="row pad channels">
        {members.length > 1 && (
          <button aria-pressed={!channel} onClick={() => setChannel('')}>
            Semua
          </button>
        )}
        {members.map((m) => (
          <button
            key={m.id}
            aria-pressed={m.id === channel}
            onClick={() => setChannel(channel === m.id ? '' : m.id)}
          >
            <PlatformLabel platform={m.platform} /> · {channelLabel(m)}
          </button>
        ))}
      </div>
      <div className="row pad">
        {members.length < channels.length && (
          <button className="link" onClick={() => setLink('merge')}>
            <Link2 size={17} />
            Hubungkan kanal
          </button>
        )}
        {members.length > 1 && (
          <button className="link" onClick={() => setLink('split')}>
            <Unlink size={17} />
            Pisahkan kanal
          </button>
        )}
      </div>
      <Types active={type} set={setType} types={visible.flatMap((m) => m.types)} />
      {list ? (
        rows.items.map((p) => <Card p={p} key={p.id} reel={clips} />)
      ) : (
        <Grid items={rows.items} reel={reel} />
      )}
      <Pager {...rows} />
      {face && (
        <Dialog title="Foto profil" close={() => setFace(false)}>
          <p>
            Untuk {platforms[shown.platform]} · {channelLabel(shown)}. Pilih foto profil aslinya dari galeri.
            Fotonya hanya disimpan di perangkat ini.
          </p>
          <label className="primary pick">
            Pilih foto
            <input
              type="file"
              accept="image/*"
              onChange={async (e) => {
                const file = e.target.files?.[0]
                if (!file) return
                try {
                  const image = await makeFace(file)
                  settings({ faces: { ...prefs.faces, [shown.id]: image } })
                  setFace(false)
                  notify('Foto profil diganti.')
                } catch {
                  notify('Foto ini tidak bisa dibuka. Coba JPG atau PNG.')
                }
              }}
            />
          </label>
          {prefs.faces?.[shown.id] && (
            <button
              className="link"
              onClick={() => {
                const faces = { ...prefs.faces }
                delete faces[shown.id]
                settings({ faces })
                setFace(false)
              }}
            >
              Kembalikan foto otomatis
            </button>
          )}
        </Dialog>
      )}
      {link && (
        <Dialog
          title={link === 'merge' ? 'Hubungkan kanal' : 'Pisahkan kanal'}
          close={() => {
            setLink(undefined)
            setChoice('')
          }}
        >
          <label>
            Pilih kanal
            <select value={choice} onChange={(e) => setChoice(e.target.value)}>
              <option value="">Pilih akun</option>
              {options.map((o) => (
                <option key={o.id} value={o.id}>
                  {platforms[o.platform]} · {channelLabel(o)}
                </option>
              ))}
            </select>
          </label>
          {chosen && (
            <>
              <div className="samples">
                <Sample c={members.find((m) => m.id !== choice) ?? c} />
                <Sample c={chosen} />
              </div>
              <p>
                {link === 'merge'
                  ? 'Tampilkan arsip kedua kanal dalam satu profil?'
                  : 'Tampilkan kanal yang dipilih secara terpisah?'}{' '}
                File asli dan favorit tetap ada.
              </p>
              <button className="primary" onClick={confirm}>
                {link === 'merge' ? 'Konfirmasi penggabungan' : 'Konfirmasi pemisahan'}
              </button>
            </>
          )}
        </Dialog>
      )}
    </>
  )
}
const tabs = [
  ['Favorit', Heart],
  ['Tersimpan', Bookmark],
  ['Riwayat', History],
] as const
export function Library() {
  const { clearHistory } = useSession(),
    marks = useMarks(),
    [tab, setTab] = useRemember('tab', 0),
    [confirm, setConfirm] = useState(false)
  const field = (['favorite', 'saved', 'seen'] as const)[tab]
  // Yang terakhir ditandai atau dibuka tampil paling atas. Tanda lama belum mencatat waktunya.
  const when = (['favoriteAt', 'savedAt', 'seen'] as const)[tab],
    timed: string[] = [],
    rest: string[] = []
  for (const id of Object.keys(marks)) if (marks[id][field]) (marks[id][when] ? timed : rest).push(id)
  timed.sort((a, b) => marks[b][when]! - marks[a][when]!)
  const filter = { ids: [...timed, ...rest], pinned: timed.length },
    rows = useRows(filter),
    items = rows.items
  const reel = { filter, count: rows.count, title: 'Koleksi' }
  return (
    <>
      <Header title="Koleksi">
        <RefreshButton />
      </Header>
      <Continue />
      <div className="tabs library">
        {tabs.map(([label, Icon], i) => (
          <button key={label} aria-pressed={i === tab} onClick={() => setTab(i)}>
            <Icon size={17} />
            {label}
          </button>
        ))}
      </div>
      {tab === 2 && items.length > 0 && (
        <button className="link danger pad" onClick={() => setConfirm(true)}>
          <Trash2 size={16} />
          Hapus riwayat perangkat ini
        </button>
      )}
      {items.length > 0 ? (
        <Grid items={items} reel={reel} />
      ) : (
        !rows.loading && (
          <Empty>
            {
              [
                'Ketuk hati di postingan yang ingin kamu temukan lagi.',
                'Ketuk ikon simpan untuk menambahkan postingan ke sini.',
                'Arsip yang kamu buka akan muncul di sini.',
              ][tab]
            }
            <Link className="action" to="/">
              Buka Beranda
            </Link>
          </Empty>
        )
      )}
      <Pager {...rows} />
      {confirm && (
        <Dialog title="Hapus riwayat perangkat ini?" close={() => setConfirm(false)}>
          <p>Riwayat dan progres menonton akan dihapus. File asli, favorit, dan simpanan tetap ada.</p>
          <button
            className="primary"
            onClick={() => {
              void clearHistory()
              setConfirm(false)
            }}
          >
            Hapus riwayat
          </button>
          <button className="action" onClick={() => setConfirm(false)}>
            Batal
          </button>
        </Dialog>
      )}
    </>
  )
}
