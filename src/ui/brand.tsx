import { useEffect, useRef, useState } from 'react'
import brand from '../app/brand.json'
import { appName } from '../app/session'
import { reduced } from './swipe'

const glyphs = [
  ['r', 0, 'M0 0H53V33C65 8 88-4 121-3V49C79 48 55 69 55 112V200H0Z'],
  ['f', 313, 'M25 200V45H0V0H25V-5C25-53 53-78 104-78H139V-32H112C90-32 80-23 80-4V0H134V45H80V200Z'],
  [
    'e',
    441,
    'M201 118H54C59 145 77 160 104 160C126 160 139 151 145 140H198C187 181 152 205 103 205C40 205 0 162 0 100C0 41 43-5 103-5C165-5 202 38 202 98Q202 109 201 118ZM54 80H149C146 54 129 39 103 39C78 39 60 54 54 80Z',
  ],
  [
    'e',
    651,
    'M201 118H54C59 145 77 160 104 160C126 160 139 151 145 140H198C187 181 152 205 103 205C40 205 0 162 0 100C0 41 43-5 103-5C165-5 202 38 202 98Q202 109 201 118ZM54 80H149C146 54 129 39 103 39C78 39 60 54 54 80Z',
  ],
  [
    'd',
    861,
    'M155-77H210V200H157V175C143 194 122 205 94 205C40 205 0 160 0 100C0 39 40-5 94-5C121-5 142 6 155 23ZM55 100C55 133 75 156 106 156C136 156 157 133 157 100C157 67 136 44 106 44C75 44 55 67 55 100Z',
  ],
  [
    's',
    1080,
    'M174 61H122C120 45 107 37 87 37C68 37 58 44 58 55C58 66 70 71 100 77C149 87 177 100 177 139C177 179 142 205 90 205C37 205 2 180 0 137H53C56 154 69 163 92 163C111 163 123 156 123 145C123 133 110 129 78 122C31 113 5 97 5 60C5 22 40-5 89-5C140-5 171 19 174 61Z',
  ],
] as const

const feedRows = [
  [-25, -18, 46, 'launchRow1'],
  [-25, 0, 54, 'launchRow2'],
  [-25, 18, 38, 'launchRow3'],
] as const

function Symbol({ children }: { children?: React.ReactNode }) {
  return (
    <g>
      <circle r="61" fill="var(--logo-accent, #75E2BF)" />
      {children}
      <path fillRule="evenodd" d={brand.mark} fill="var(--logo-ink, #FFFFFF)" />
    </g>
  )
}

/** Logo resmi RaFeeds: wordmark penuh "rafeeds." dan simbol "a" untuk rail sempit. */
export function Logo() {
  return (
    <span className="brand">
      <svg className="brandMark" viewBox="-108 -108 216 216" aria-hidden="true">
        <Symbol />
      </svg>
      <svg className="brandWord" viewBox="-8 -88 1346 304" aria-hidden="true">
        <g fill="var(--logo-ink, #FFFFFF)">
          {glyphs.map(([, x, d], i) => (
            <g key={i} transform={`translate(${x} 0)`}>
              <path fillRule="evenodd" d={d} />
            </g>
          ))}
        </g>
        <g transform="translate(215 100)">
          <Symbol />
        </g>
        <circle cx="1300" cy="172" r="30" fill="var(--logo-accent, #75E2BF)" />
      </svg>
      <span className="sr-only">{appName}</span>
    </span>
  )
}

let opened = false

/** Animasi pembuka logo sekali saat aplikasi pertama kali dijalankan. */
export function LaunchSplash({ hold = false }: { hold?: boolean }) {
  const [phase, setPhase] = useState<'play' | 'out' | 'done'>(() => (opened || reduced() ? 'done' : 'play'))
  const [played, setPlayed] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null),
    stageRef = useRef<SVGSVGElement>(null)

  useEffect(() => {
    if (phase === 'done') return
    opened = true
    const el = phase === 'play' ? stageRef.current : rootRef.current
    if (el?.getAnimations && !el.getAnimations().length) {
      if (phase === 'play') setPlayed(true)
      else setPhase('done')
    }
  }, [phase])

  useEffect(() => {
    if (phase === 'play' && played && !hold) setPhase('out')
  }, [phase, played, hold])

  if (phase === 'done') return null
  return (
    <div
      ref={rootRef}
      className={'launch' + (phase === 'out' ? ' out' : '')}
      aria-hidden="true"
      onAnimationEnd={(e) => {
        if (e.target === e.currentTarget && phase === 'out') setPhase('done')
      }}
    >
      <svg
        ref={stageRef}
        className="launchLogo"
        viewBox="-120 -296 1570 720"
        onAnimationEnd={(e) => {
          if (e.target === e.currentTarget) setPlayed(true)
        }}
      >
        <defs>
          <clipPath id="rf-launch-disc">
            <circle r="60" />
          </clipPath>
        </defs>
        <g fill="var(--logo-ink, #FFFFFF)">
          {glyphs.map(([char, x, d], i) => (
            <g key={char + i} transform={`translate(${x} 0)`}>
              <g className={'launchGlyph glyph' + i}>
                <path fillRule="evenodd" d={d} />
              </g>
            </g>
          ))}
        </g>
        <g transform="translate(215 100)">
          <g className="launchA">
            <g className="launchTilt">
              <Symbol>
                <g clipPath="url(#rf-launch-disc)">
                  {feedRows.map(([cx, y, w, cls]) => (
                    <g key={cls} className={cls}>
                      <circle cx={cx} cy={y} r="5.5" fill="var(--bg)" />
                      <rect x={cx + 12} y={y - 5} width={w} height="10" rx="5" fill="var(--bg)" />
                    </g>
                  ))}
                </g>
              </Symbol>
            </g>
          </g>
        </g>
        <g transform="translate(1300 172)">
          <g className="launchDot">
            <circle r="30" fill="var(--logo-accent, #75E2BF)" />
          </g>
        </g>
      </svg>
    </div>
  )
}
