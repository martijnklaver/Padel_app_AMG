import { useState } from 'react'
import { computeRankingFromMatches, assignPositions } from '../../utils/tournament'

function sessionWinnerNames(session, players, matches) {
  const sessionPlayers = players.filter((p) => session.player_ids?.includes(p.id))
  const sessionMatches = matches.filter((m) => m.session_id === session.id && m.is_completed)
  if (sessionMatches.length === 0) return []

  const ranking = assignPositions(
    computeRankingFromMatches(sessionPlayers, sessionMatches).filter((p) => p.played > 0),
    (p) => p.winPct
  )
  return ranking.filter((p) => p.position === 1).map((p) => p.name)
}

export default function SessionListItem({ session, players, matches, onClick, onDelete, onEdit }) {
  const dateStr = new Date(session.date + 'T12:00:00').toLocaleDateString('nl-NL', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  })

  const [menuOpen, setMenuOpen] = useState(false)
  const hasPhoto = !!session.photo_url
  const winners = sessionWinnerNames(session, players, matches ?? [])

  return (
    <div
      className={`group relative flex items-center gap-3 rounded-2xl border ${menuOpen ? 'z-30' : ''} ${
        hasPhoto ? 'border-gray-200' : 'card hover:border-primary/30 transition-colors'
      }`}
    >
      {hasPhoto && (
        <>
          <img
            src={session.photo_url}
            alt=""
            className="absolute inset-0 w-full h-full object-cover rounded-2xl"
          />
          <div className="absolute inset-0 bg-black/45 rounded-2xl" />
        </>
      )}

      <button
        onClick={onClick}
        className={`relative z-10 flex-1 text-left min-w-0 ${hasPhoto ? 'p-4' : ''}`}
      >
        <p className={`font-semibold text-sm ${hasPhoto ? 'text-white' : 'text-gray-900'}`}>
          {dateStr}
        </p>
        {session.location && (
          <p className={`text-xs mt-0.5 truncate ${hasPhoto ? 'text-white/85' : 'text-gray-500'}`}>
            📍 {session.location}
          </p>
        )}
        {winners.length > 0 && (
          <p className={`text-xs mt-0.5 font-medium ${hasPhoto ? 'text-white' : 'text-amber-700'}`}>
            🏆 {winners.join(' & ')}
          </p>
        )}
      </button>

      <div className={`relative z-10 flex items-center gap-1 shrink-0 ${hasPhoto ? 'pr-2' : '-mr-2'}`}>
        {session.is_active && (
          <span className="text-xs font-semibold px-2 py-1 rounded-full bg-primary/10 text-primary whitespace-nowrap">
            🟠 Actief
          </span>
        )}
        {(onDelete || (!session.is_active && onEdit)) && (
          <div className="relative">
            <button
              onClick={(e) => { e.stopPropagation(); setMenuOpen((o) => !o) }}
              className={`w-11 h-11 flex items-center justify-center rounded-full text-xl leading-none ${
                hasPhoto ? 'text-white/90 hover:bg-white/10' : 'text-gray-400 hover:bg-gray-100'
              }`}
              aria-label="Meer acties"
              aria-expanded={menuOpen}
            >
              ⋯
            </button>
            {menuOpen && (
              <>
                {/* klik buiten het menu sluit het */}
                <div className="fixed inset-0 z-20" onClick={(e) => { e.stopPropagation(); setMenuOpen(false) }} />
                <div className="absolute right-0 top-full mt-1 z-30 w-44 bg-white rounded-xl shadow-lg border border-gray-100 py-1 text-sm">
                  {!session.is_active && onEdit && (
                    <button
                      onClick={(e) => { e.stopPropagation(); setMenuOpen(false); onEdit(session) }}
                      className="w-full text-left px-4 py-3 text-gray-700 hover:bg-gray-50"
                    >
                      ✏️ Bewerken
                    </button>
                  )}
                  {onDelete && (
                    <button
                      onClick={(e) => { e.stopPropagation(); setMenuOpen(false); onDelete(session) }}
                      className="w-full text-left px-4 py-3 text-red-600 hover:bg-red-50"
                    >
                      🗑️ Verwijderen
                    </button>
                  )}
                </div>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
