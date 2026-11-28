import { useState, useEffect, useCallback, useRef } from 'react'
import { supabase, subscribeToSession, uploadPlayerAvatar } from '../../supabaseClient'
import RoundCard from './RoundCard'
import LiveRanking from './LiveRanking'
import ScheduleAccordion from './ScheduleAccordion'
import EditMatchDialog from './EditMatchDialog'
import ConfirmDialog from '../shared/ConfirmDialog'
import PlayerAvatar from '../shared/PlayerAvatar'
import SessionPhoto from './SessionPhoto'
import SessionAchievements from './SessionAchievements'
import { ServeModeToggle, getServeMode, setServeMode } from './serve/common'

function NicknameDialog({ session, players, nicknames, onSave, onClose, onPlayersUpdated }) {
  const sessionPlayers = players.filter((p) => session.player_ids.includes(p.id))
  const [local, setLocal] = useState({ ...nicknames })
  const [saving, setSaving] = useState(false)
  const [uploading, setUploading] = useState({})

  const handleSave = async () => {
    setSaving(true)
    const clean = Object.fromEntries(
      Object.entries(local).filter(([, v]) => v?.trim())
    )
    await supabase.from('sessions').update({ nicknames: clean }).eq('id', session.id)
    onSave(clean)
    setSaving(false)
  }

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-2xl shadow-xl p-6 w-full max-w-sm">
        <h3 className="font-bold text-gray-900 text-lg mb-4">Bijnamen aanpassen</h3>
        <div className="space-y-3 mb-6">
          {sessionPlayers.map((p) => (
            <div key={p.id} className="flex items-center gap-3">
              <div className="shrink-0 flex flex-col items-center gap-1">
                <div className="relative">
                  <PlayerAvatar player={p} size={48} />
                  {uploading[p.id] && (
                    <div className="absolute inset-0 flex items-center justify-center bg-white/70 rounded-full text-xs text-gray-400">·</div>
                  )}
                </div>
                {!uploading[p.id] && (
                  <div className="flex gap-2">
                    <label className="text-xs text-gray-400 hover:text-primary cursor-pointer leading-none">
                      📷
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={async (e) => {
                          const file = e.target.files[0]
                          e.target.value = ''
                          if (!file) return
                          setUploading(u => ({ ...u, [p.id]: true }))
                          const { url } = await uploadPlayerAvatar(p.id, file)
                          if (url) onPlayersUpdated?.(players.map(pl => pl.id === p.id ? { ...pl, avatar_url: url } : pl))
                          setUploading(u => ({ ...u, [p.id]: false }))
                        }}
                      />
                    </label>
                    <label className="text-xs text-gray-400 hover:text-primary cursor-pointer leading-none">
                      📸
                      <input
                        type="file"
                        accept="image/*"
                        capture="user"
                        className="hidden"
                        onChange={async (e) => {
                          const file = e.target.files[0]
                          e.target.value = ''
                          if (!file) return
                          setUploading(u => ({ ...u, [p.id]: true }))
                          const { url } = await uploadPlayerAvatar(p.id, file)
                          if (url) onPlayersUpdated?.(players.map(pl => pl.id === p.id ? { ...pl, avatar_url: url } : pl))
                          setUploading(u => ({ ...u, [p.id]: false }))
                        }}
                      />
                    </label>
                  </div>
                )}
              </div>
              <div className="flex-1">
                <p className="text-xs font-medium text-gray-600 mb-1">{p.name}</p>
                <input
                  type="text"
                  placeholder="Bijnaam (optioneel)"
                  value={local[p.id] || ''}
                  onChange={(e) => setLocal((prev) => ({ ...prev, [p.id]: e.target.value }))}
                  className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
                />
              </div>
            </div>
          ))}
        </div>
        <div className="flex gap-3">
          <button onClick={onClose} className="flex-1 btn-secondary">Annuleren</button>
          <button onClick={handleSave} disabled={saving} className="flex-1 btn-primary">
            {saving ? 'Opslaan...' : 'Opslaan'}
          </button>
        </div>
      </div>
    </div>
  )
}

export default function ActiveSessionScreen({ session, players, onSessionEnd, onBack, editMode, onDoneEditing, onPlayersUpdated }) {
  const [schedule, setSchedule] = useState([])
  const [matches, setMatches] = useState([])
  const [editData, setEditData] = useState(null)
  const [showStop, setShowStop] = useState(false)
  const [stopping, setStopping] = useState(false)
  const [nicknames, setNicknames] = useState(session.nicknames ?? {})
  const [showNicknameDialog, setShowNicknameDialog] = useState(false)
  const [photoUrl, setPhotoUrl] = useState(session.photo_url ?? null)
  const [showPhoto, setShowPhoto] = useState(!!session.photo_url)
  const [showInfo, setShowInfo] = useState(false)
  const recalcRef = useRef(false)

  useEffect(() => {
    setPhotoUrl(session.photo_url ?? null)
    setShowPhoto(!!session.photo_url)
  }, [session.id])

  const fetchData = useCallback(async () => {
    const [{ data: sch }, { data: mch }] = await Promise.all([
      supabase.from('schedule').select('*').eq('session_id', session.id).order('round_number'),
      supabase.from('matches').select('*').eq('session_id', session.id).order('round_number'),
    ])
    const freshSch = sch ?? []
    setSchedule(freshSch)
    setMatches(mch ?? [])
    return freshSch
  }, [session.id])

  // Bepaalt de "huidige ronde": altijd de ronde met het laagste round_number
  // die nog niet volledig is voltooid — ongeacht of latere rondes (bijv. via
  // het volledig schema overzicht) al wel zijn ingevuld. Zet is_current in de
  // schedule tabel dienovereenkomstig.
  const recalcCurrentRound = useCallback(async (freshSchedule) => {
    if (recalcRef.current || freshSchedule.length === 0) return
    recalcRef.current = true

    try {
      const incompleteRounds = freshSchedule.filter((r) => !r.is_completed).map((r) => r.round_number)
      const targetRound = incompleteRounds.length > 0 ? Math.min(...incompleteRounds) : null

      if (targetRound === null) {
        if (session.is_active) {
          await supabase
            .from('schedule')
            .update({ is_current: false })
            .eq('session_id', session.id)
          await supabase
            .from('sessions')
            .update({ is_active: false, is_completed: true })
            .eq('id', session.id)
          onSessionEnd({ ...session, is_active: false, is_completed: true })
        }
        return
      }

      const alreadyCorrect = freshSchedule.every(
        (r) => Boolean(r.is_current) === (r.round_number === targetRound)
      )
      if (alreadyCorrect) return

      await supabase
        .from('schedule')
        .update({ is_current: false })
        .eq('session_id', session.id)
        .neq('round_number', targetRound)
      await supabase
        .from('schedule')
        .update({ is_current: true })
        .eq('session_id', session.id)
        .eq('round_number', targetRound)

      await fetchData()
    } finally {
      recalcRef.current = false
    }
  }, [session, fetchData, onSessionEnd])

  useEffect(() => {
    fetchData().then(recalcCurrentRound)
  }, [fetchData, recalcCurrentRound])

  useEffect(() => {
    const unsub = subscribeToSession(session.id, fetchData)
    return unsub
  }, [session.id, fetchData])

  const [savedToast, setSavedToast] = useState(null)
  // Telt op na elke opgeslagen score: de rondekaart opent dan meteen 'Wie serveert?'
  const [pickerSignal, setPickerSignal] = useState(0)
  const [serveMode, setServeModeState] = useState(() => getServeMode(session.id))
  const changeServeMode = (mode) => {
    setServeModeState(mode)
    setServeMode(session.id, mode)
  }
  const toastTimer = useRef(null)
  useEffect(() => () => clearTimeout(toastTimer.current), [])

  const showToast = (text, ms = 3000) => {
    setSavedToast(text)
    clearTimeout(toastTimer.current)
    toastTimer.current = setTimeout(() => setSavedToast(null), ms)
  }

  // opts.duplicate: wedstrijd was al ingevoerd (ander toestel) → alleen verversen
  // opts.quiet: bestaand potje aangepast → verversen zonder 'Wie serveert?'
  const handleScoreSaved = useCallback(async (opts = {}) => {
    const freshSch = await fetchData()
    await recalcCurrentRound(freshSch)
    if (opts.duplicate) {
      showToast('Deze wedstrijd was al ingevoerd — de stand is bijgewerkt', 4500)
      return
    }
    if (opts.quiet) return
    // Korte bevestiging zodat duidelijk is dat de score is opgeslagen
    showToast('✓ Score opgeslagen — aanpassen kan via ✏️')
    setPickerSignal((n) => n + 1)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fetchData, recalcCurrentRound])

  // Telefoon die uit de slaapstand komt of terug naar de app schakelt: direct
  // de nieuwste stand ophalen, zodat er niet op een oude stand wordt ingevoerd.
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === 'visible') fetchData().then(recalcCurrentRound)
    }
    document.addEventListener('visibilitychange', onVisible)
    window.addEventListener('focus', onVisible)
    return () => {
      document.removeEventListener('visibilitychange', onVisible)
      window.removeEventListener('focus', onVisible)
    }
  }, [fetchData, recalcCurrentRound])

  const handleStop = async () => {
    setStopping(true)
    await supabase
      .from('sessions')
      .update({ is_active: false, is_completed: true })
      .eq('id', session.id)
    onSessionEnd({ ...session, is_active: false, is_completed: true })
  }

  const currentRows = schedule.filter((r) => r.is_current)
  const currentRound = currentRows[0]?.round_number ?? null
  const allRounds = [...new Set(schedule.map((r) => r.round_number))].sort((a, b) => a - b)
  const nextRound = currentRound ? allRounds.find((r) => r > currentRound) : null
  const nextRows = nextRound ? schedule.filter((r) => r.round_number === nextRound) : []

  // Eerste potje: meteen 'Wie serveert?' openen (één keer per sessie op dit toestel)
  useEffect(() => {
    if (!currentRound || currentRound !== allRounds[0] || matches.length > 0) return
    const key = `padel:firstPick:${session.id}`
    try {
      if (localStorage.getItem(key)) return
      localStorage.setItem(key, '1')
    } catch {
      /* opslag niet beschikbaar */
    }
    setPickerSignal((n) => n + 1)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentRound, matches.length, session.id])

  const dateStr = new Date(session.date + 'T12:00:00').toLocaleDateString('nl-NL', {
    day: 'numeric', month: 'long', year: 'numeric',
  })

  return (
    <div className="max-w-lg mx-auto p-4 pb-20">
      {savedToast && (
        <div
          role="status"
          className="fixed left-1/2 -translate-x-1/2 bottom-24 z-50 bg-gray-900 text-white text-sm font-medium px-4 py-2.5 rounded-full shadow-lg"
        >
          {savedToast}
        </div>
      )}
      {/* Header */}
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-3">
          {onBack && (
            <button
              onClick={onBack}
              className="text-gray-400 hover:text-gray-700 transition-colors text-lg leading-none"
              title="Terug naar home"
            >
              ←
            </button>
          )}
          <div>
            <div className="flex items-center gap-1.5">
              <p className="text-xs text-gray-400">{dateStr}</p>
              {session.player_order?.length === 5 && (
                <button
                  onClick={() => setShowInfo((v) => !v)}
                  className="text-xs text-gray-300 hover:text-primary transition-colors leading-none"
                  title="Spelersvolgorde"
                >
                  ℹ️
                </button>
              )}
            </div>
            {session.location && (
              <p className="text-xs text-gray-400">📍 {session.location}</p>
            )}
            {showInfo && session.player_order?.length === 5 && (
              <p className="text-xs text-gray-400 mt-0.5">
                {session.player_order.map((id, i) => {
                  const name = nicknames?.[id]?.trim() || players.find((p) => p.id === id)?.name || '?'
                  return `${i + 1}: ${name}`
                }).join(' · ')}
              </p>
            )}
          </div>
        </div>
        <div className="flex items-center gap-3 shrink-0">
          <button
            onClick={() => setShowPhoto((v) => !v)}
            className="text-xs text-gray-400 hover:text-primary transition-colors whitespace-nowrap"
          >
            📷 Picca van de dag
          </button>
          <button
            onClick={() => setShowNicknameDialog(true)}
            className="text-xs text-gray-400 hover:text-primary transition-colors whitespace-nowrap"
          >
            ✏️ Bijnamen
          </button>
        </div>
      </div>

      {showPhoto && (
        <SessionPhoto
          sessionId={session.id}
          photoUrl={photoUrl}
          onUpdated={(url) => { setPhotoUrl(url); setShowPhoto(true) }}
        />
      )}

      {/* Huidige ronde */}
      {currentRows.length > 0 && (
        <RoundCard
          title={`Ronde ${currentRound}`}
          scheduleRows={currentRows}
          session={session}
          players={players}
          matches={matches}
          nicknames={nicknames}
          onScoreSaved={handleScoreSaved}
          onEdit={(match, row) => setEditData({ match, row })}
          openPickerSignal={pickerSignal}
          serveMode={serveMode}
          allSchedule={schedule}
        />
      )}

      {/* Volgende ronde */}
      {nextRows.length > 0 && (
        <RoundCard
          title={`Volgende ronde (ronde ${nextRound})`}
          scheduleRows={nextRows}
          session={session}
          players={players}
          matches={matches}
          nicknames={nicknames}
          muted
        />
      )}

      {/* Schema accordion */}
      <ScheduleAccordion
        schedule={schedule}
        matches={matches}
        players={players}
        session={session}
        nicknames={nicknames}
        onScoreSaved={handleScoreSaved}
        onEdit={editMode ? (match, row) => setEditData({ match, row }) : undefined}
      />

      {/* Live ranking */}
      <LiveRanking session={session} players={players} matches={matches} nicknames={nicknames} />

      {/* Achievements van deze sessie */}
      <SessionAchievements sessionId={session.id} players={players} nicknames={nicknames} />

      {/* Stop / Klaar-knop */}
      <div className="mt-4">
        {editMode ? (
          <button
            onClick={onDoneEditing}
            className="w-full py-2 text-sm text-white bg-primary rounded-lg hover:bg-primary-hover"
          >
            Klaar met bewerken
          </button>
        ) : (
          <button
            onClick={() => setShowStop(true)}
            className="w-full py-2 text-sm font-medium text-red-500 border border-red-300 rounded-lg hover:bg-red-50 transition-colors"
          >
            Stop sessie
          </button>
        )}
      </div>

      {/* Serveerder kiezen: met minigames of automatisch (klein, onderaan) */}
      {currentRound && (
        <div className="mt-4 flex items-center justify-between gap-3">
          <span className="text-xs text-gray-400">Wie serveert er?</span>
          <ServeModeToggle value={serveMode} onChange={changeServeMode} compact />
        </div>
      )}

      {/* Dialogen */}
      {showStop && (
        <ConfirmDialog
          title="Sessie stoppen?"
          message="De sessie wordt gestopt. De huidige stand wordt bewaard."
          confirmLabel="Stop sessie"
          onConfirm={handleStop}
          onCancel={() => setShowStop(false)}
        />
      )}

      {editData && (
        <EditMatchDialog
          match={editData.match}
          session={session}
          players={players}
          nicknames={nicknames}
          onSaved={() => { setEditData(null); fetchData() }}
          onClose={() => setEditData(null)}
        />
      )}

      {showNicknameDialog && (
        <NicknameDialog
          session={session}
          players={players}
          nicknames={nicknames}
          onSave={(updated) => { setNicknames(updated); setShowNicknameDialog(false) }}
          onClose={() => setShowNicknameDialog(false)}
          onPlayersUpdated={onPlayersUpdated}
        />
      )}
    </div>
  )
}
