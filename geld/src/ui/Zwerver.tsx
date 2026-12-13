// De profielfoto van wie moet betalen, geplakt in het hoofd van een zwerver
// (versleten muts, warrige haren, slordige baard), en van de Big Spender (hoge hoed, monocle).
import type { Player } from '../lib/types'
import { Avatar } from './ui'

// Alles in een vak van 160 × 185; het gezicht is een cirkel van 100 breed op (80, 95).
const W = 160
const H = 185

export function ZwerverAvatar({ player, face = 64 }: { player?: Player; face?: number }) {
  const scale = face / 100
  return (
    <div className="relative shrink-0" style={{ width: W * scale, height: H * scale }} role="img" aria-label={`${player?.name ?? 'Iemand'} als zwerver`}>
      {/* achter het gezicht: warrige haren */}
      <svg viewBox={`0 0 ${W} ${H}`} className="absolute inset-0 w-full h-full" aria-hidden>
        <path
          d="M30 70 C14 86 18 104 24 120 C16 128 22 140 34 138 C30 120 32 100 38 86 Z M130 70 C146 86 142 104 136 120 C144 128 138 140 126 138 C130 120 128 100 122 86 Z"
          fill="#6b5a45"
        />
        <path d="M24 96 l-8 6 M22 112 l-9 3 M136 96 l8 6 M138 112 l9 3" stroke="#4a3d2f" strokeWidth="3" strokeLinecap="round" />
      </svg>

      {/* de foto als gezicht */}
      <div className="absolute rounded-full overflow-hidden" style={{ left: 30 * scale, top: 45 * scale, width: 100 * scale, height: 100 * scale }}>
        <Avatar player={player} size={100 * scale} />
      </div>

      {/* ervoor: vuil, baard en muts */}
      <svg viewBox={`0 0 ${W} ${H}`} className="absolute inset-0 w-full h-full pointer-events-none" aria-hidden>
        {/* vuile vegen op de wangen */}
        <ellipse cx="54" cy="110" rx="9" ry="5" fill="#5b4632" opacity=".35" transform="rotate(-18 54 110)" />
        <ellipse cx="108" cy="104" rx="6" ry="4" fill="#5b4632" opacity=".3" />
        {/* slordige baard over de kin */}
        <path
          d="M34 112 C38 128 50 136 64 138 C72 134 88 134 96 138 C110 136 122 128 126 112
             C130 130 128 146 120 158 L116 152 L112 168 L104 160 L98 178 L90 166 L82 182 L74 166 L66 178 L60 160
             L52 168 L48 152 L40 158 C32 146 30 130 34 112 Z"
          fill="#7a6248"
        />
        <path d="M58 150 l2 12 M70 154 l1 14 M82 156 l0 14 M94 154 l-1 14 M104 150 l-2 12" stroke="#5b4632" strokeWidth="2.2" strokeLinecap="round" />
        {/* snor */}
        <path d="M62 126 C70 120 76 122 80 126 C84 122 90 120 98 126 C92 130 86 130 80 128 C74 130 68 130 62 126 Z" fill="#6b5440" />
        {/* versleten muts met omgeslagen rand, lapje en pompon */}
        <path d="M26 70 C26 30 52 16 80 16 C108 16 134 30 134 70 Z" fill="#8a6a45" />
        <path d="M44 34 l8 30 M62 24 l4 40 M80 22 v42 M98 24 l-4 40 M116 34 l-8 30" stroke="#735634" strokeWidth="2" />
        <rect x="96" y="34" width="20" height="16" rx="2" fill="#a9864f" stroke="#5b4128" strokeWidth="1.5" strokeDasharray="3 2" transform="rotate(8 106 42)" />
        <path d="M22 66 h116 a4 4 0 0 1 4 4 v10 a4 4 0 0 1 -4 4 h-116 a4 4 0 0 1 -4 -4 v-10 a4 4 0 0 1 4 -4 Z" fill="#6e5234" />
        <path d="M30 68 v14 M42 68 v14 M54 68 v14 M66 68 v14 M78 68 v14 M90 68 v14 M102 68 v14 M114 68 v14 M126 68 v14" stroke="#5a4229" strokeWidth="2" />
        <circle cx="80" cy="13" r="10" fill="#b08d5e" />
        <path d="M72 7 l-4 -4 M80 3 v-4 M88 7 l4 -4 M70 15 h-5 M90 15 h5" stroke="#8a6a45" strokeWidth="2" strokeLinecap="round" />
      </svg>
    </div>
  )
}

// De Big Spender: wie het meest terugkrijgt, met hoge hoed, monocle aan een kettinkje,
// gekrulde snor en een strikje. Zelfde vak en gezichtscirkel als de zwerver.
export function BankAvatar({ player, face = 64 }: { player?: Player; face?: number }) {
  const scale = face / 100
  return (
    <div className="relative shrink-0" style={{ width: W * scale, height: H * scale }} role="img" aria-label={`${player?.name ?? 'Iemand'} als Big Spender`}>
      <div className="absolute rounded-full overflow-hidden" style={{ left: 30 * scale, top: 45 * scale, width: 100 * scale, height: 100 * scale }}>
        <Avatar player={player} size={100 * scale} />
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} className="absolute inset-0 w-full h-full pointer-events-none" aria-hidden>
        {/* hoge hoed */}
        <rect x="46" y="2" width="68" height="58" rx="5" fill="#1f2937" />
        <rect x="46" y="42" width="68" height="11" fill="#b91c1c" />
        <ellipse cx="80" cy="62" rx="58" ry="9" fill="#111827" />
        <path d="M52 8 v30" stroke="#374151" strokeWidth="3" strokeLinecap="round" />
        {/* monocle met kettinkje */}
        <circle cx="99" cy="90" r="14" fill="#fef3c7" fillOpacity=".18" stroke="#ca8a04" strokeWidth="3.5" />
        <path d="M111 98 C122 110 120 128 132 146" stroke="#ca8a04" strokeWidth="2" fill="none" strokeDasharray="3 2" />
        {/* gekrulde snor */}
        <path
          d="M80 122 C74 116 64 116 58 122 C54 126 48 124 48 118 C46 128 58 132 66 127 C72 124 76 124 80 126
             C84 124 88 124 94 127 C102 132 114 128 112 118 C112 124 106 126 102 122 C96 116 86 116 80 122 Z"
          fill="#374151"
        />
        {/* strikje */}
        <path d="M80 156 L62 146 L62 166 Z M80 156 L98 146 L98 166 Z" fill="#b91c1c" />
        <circle cx="80" cy="156" r="5" fill="#7f1d1d" />
      </svg>
    </div>
  )
}
