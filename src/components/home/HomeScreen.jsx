import { useState, useEffect, useCallback } from 'react'
import { supabase, runHistoricalAchievements } from '../../supabaseClient'
import SessionListItem from './SessionListItem'
import NewSessionModal from './NewSessionModal'
import ConfirmDialog from '../shared/ConfirmDialog'
import HomeHero from './HomeHero'

export default function HomeScreen({ players, onSessionCreated, onSelectSession, onEditSession, onPlayersUpdated }) {
  const [sessions, setSessions] = useState([])
  const [matches, setMatches] = useState([])
  const [loading, setLoading] = useState(true)
  const [showModal, setShowModal] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState(null)
  const [deleting, setDeleting] = useState(false)

  const fetchSessions = useCallback(async () => {
    const [{ data: sessionData }, { data: matchData }] = await Promise.all([
      supabase
        .from('sessions')
        .select('*')
        .order('date', { ascending: false })
        .order('created_at', { ascending: false }),
      supabase.from('matches').select('*').eq('is_completed', true),
    ])
    setSessions(sessionData ?? [])
    setMatches(matchData ?? [])
    setLoading(false)
  }, [])

  useEffect(() => {
    fetchSessions()
  }, [fetchSessions])

  const handleCreated = (session) => {
    setShowModal(false)
    fetchSessions()
    onSessionCreated(session)
  }

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return
    setDeleting(true)
    await supabase.from('matches').delete().eq('session_id', deleteTarget.id)
    await supabase.from('schedule').delete().eq('session_id', deleteTarget.id)
    await supabase.from('sessions').delete().eq('id', deleteTarget.id)
    // Achievements zijn afgeleid van de sessiegeschiedenis — na een verwijdering
    // klopt alleen een volledige herberekening nog met de werkelijke data.
    await runHistoricalAchievements()
    setDeleteTarget(null)
    setDeleting(false)
    fetchSessions()
  }

  const dateStr = (s) =>
    new Date(s.date + 'T12:00:00').toLocaleDateString('nl-NL', {
      day: 'numeric', month: 'long', year: 'numeric',
    })

  return (
    <div className="max-w-lg mx-auto p-4 pb-24">
      <div className="mb-6 pt-2">
        <h1 className="text-2xl font-bold text-gray-900">Padelapp voor de boys</h1>
      </div>

      {/* Zwevende actieknop: altijd binnen duimbereik, ook na scrollen */}
      <button
        onClick={() => setShowModal(true)}
        className="btn-primary fixed right-4 bottom-[calc(5.5rem+env(safe-area-inset-bottom))] md:bottom-8 z-40 rounded-full shadow-lg px-5 py-3.5 text-sm whitespace-nowrap"
      >
        + Nieuwe sessie
      </button>

      {/* TIJDELIJK: versiecheck — verwijderen zodra bevestigd is dat live de nieuwste versie draait */}
      <button
        onClick={() => alert('Versie van 28 november 2026')}
        className="w-full mb-4 rounded-lg border-2 border-dashed border-orange-400 bg-orange-50 py-2 text-sm font-semibold text-orange-700"
      >
        🧪 Testversie: 28 november 2026
      </button>

      {!loading && <HomeHero players={players} sessions={sessions} matches={matches} />}

      {loading ? (
        // Skeleton-kaarten: voelt sneller dan een lege "Laden..."-tekst
        <div className="space-y-3" aria-busy="true" aria-label="Sessies laden">
          <div className="h-24 rounded-2xl bg-gray-200/70 animate-pulse" />
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="h-20 rounded-2xl bg-gray-200/70 animate-pulse" />
          ))}
        </div>
      ) : sessions.length === 0 ? (
        <div className="text-center py-16 text-gray-400">
          <div className="text-5xl mb-4">🎾</div>
          <p className="font-medium">Nog geen sessies</p>
          <p className="text-sm mt-1">Start je eerste sessie!</p>
        </div>
      ) : (
        <div className="space-y-5">
          {(() => {
            const byYear = sessions.reduce((acc, s) => {
              const year = new Date(s.date + 'T12:00:00').getFullYear()
              if (!acc[year]) acc[year] = []
              acc[year].push(s)
              return acc
            }, {})
            return Object.keys(byYear)
              .sort((a, b) => b - a)
              .map((year) => (
                <div key={year}>
                  <h2 className="text-xs font-semibold text-gray-400 uppercase tracking-wide mb-2 px-1">
                    {year}
                  </h2>
                  <div className="space-y-3">
                    {byYear[year].map((s) => (
                      <SessionListItem
                        key={s.id}
                        session={s}
                        players={players}
                        matches={matches}
                        onClick={() => onSelectSession(s)}
                        onDelete={(session) => setDeleteTarget(session)}
                        onEdit={onEditSession}
                      />
                    ))}
                  </div>
                </div>
              ))
          })()}
        </div>
      )}

      {showModal && (
        <NewSessionModal
          players={players}
          onCreated={handleCreated}
          onClose={() => setShowModal(false)}
          onPlayersUpdated={onPlayersUpdated}
        />
      )}

      {deleteTarget && (
        <ConfirmDialog
          title="Sessie verwijderen?"
          message={`Weet je zeker dat je de sessie van ${dateStr(deleteTarget)} wilt verwijderen? Dit verwijdert ook alle wedstrijden en scores van die sessie.`}
          confirmLabel={deleting ? 'Verwijderen...' : 'Verwijderen'}
          onConfirm={handleConfirmDelete}
          onCancel={() => setDeleteTarget(null)}
        />
      )}
    </div>
  )
}
