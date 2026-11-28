import { useState } from 'react'
import { supabase, saveMatchPoppers, isDuplicateMatch } from '../../supabaseClient'
import PopperSection from './PopperSection'
import PlayerAvatar from '../shared/PlayerAvatar'
import { primeAudio } from './serve/common'
import { TeamNames } from '../shared/PlayerName'
import SetsEditor from './SetsEditor'

export default function GamesSetsScoreInput({ scheduleRow, session, players, nicknames, onSaved }) {
  const [result, setResult] = useState(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState(null)
  const [poppers, setPoppers] = useState({})

  const playerObj = (id) => players.find((p) => p.id === id)

  const matchPlayerIds = [scheduleRow.team1_p1, scheduleRow.team1_p2, scheduleRow.team2_p1, scheduleRow.team2_p2]

  const handleSave = async () => {
    primeAudio() // iOS: geluid mag alleen starten vanuit een tik
    if (!result || saving) return
    setSaving(true)
    setError(null)

    try {
      const { data: match, error: mErr } = await supabase.from('matches').insert({
        session_id: session.id,
        round_number: scheduleRow.round_number,
        team1_p1: scheduleRow.team1_p1,
        team1_p2: scheduleRow.team1_p2,
        team2_p1: scheduleRow.team2_p1,
        team2_p2: scheduleRow.team2_p2,
        score_team1: result.score_team1,
        score_team2: result.score_team2,
        winner: result.winner,
        normalized_score_team1: result.normalized_score_team1,
        normalized_score_team2: result.normalized_score_team2,
        set_details: result.setDetails,
        is_completed: true,
      }).select().single()
      if (mErr) throw mErr

      const { error: sErr } = await supabase
        .from('schedule')
        .update({ is_completed: true })
        .eq('id', scheduleRow.id)
      if (sErr) throw sErr

      await saveMatchPoppers(match.id, session.id, scheduleRow, poppers)
      onSaved()
    } catch (e) {
      if (isDuplicateMatch(e)) {
        // Al ingevoerd (bv. op een ander toestel): stand verversen, niets dubbel opslaan
        onSaved({ duplicate: true })
        return
      }
      setError(e.message)
      setSaving(false)
    }
  }

  return (
    <div>
      <div className="flex items-center gap-2 mb-3 text-sm">
        <div className="flex-1 min-w-0 flex flex-col items-center gap-1">
          <div className="flex gap-1 justify-center">
            <PlayerAvatar player={playerObj(scheduleRow.team1_p1)} size={24} />
            <PlayerAvatar player={playerObj(scheduleRow.team1_p2)} size={24} />
          </div>
          <TeamNames ids={[scheduleRow.team1_p1, scheduleRow.team1_p2]} players={players} nicknames={nicknames} className="font-semibold text-gray-800" />
        </div>
        <span className="text-gray-300 font-bold shrink-0">vs</span>
        <div className="flex-1 min-w-0 flex flex-col items-center gap-1">
          <div className="flex gap-1 justify-center">
            <PlayerAvatar player={playerObj(scheduleRow.team2_p1)} size={24} />
            <PlayerAvatar player={playerObj(scheduleRow.team2_p2)} size={24} />
          </div>
          <TeamNames ids={[scheduleRow.team2_p1, scheduleRow.team2_p2]} players={players} nicknames={nicknames} className="font-semibold text-gray-800" />
        </div>
      </div>

      <SetsEditor setsFormat={session.sets_format} onChange={setResult} />

      {error && <p className="text-red-500 text-xs text-center mt-2">{error}</p>}

      <PopperSection
        playerIds={matchPlayerIds}
        players={players}
        nicknames={nicknames}
        counts={poppers}
        onChange={setPoppers}
      />

      {!result && !saving && (
        <p className="text-xs text-gray-500 text-center mt-2">Vul de sets in om op te slaan</p>
      )}
      <button
        onClick={handleSave}
        disabled={!result || saving}
        className="btn-primary w-full mt-4 flex items-center justify-center"
      >
        {saving ? (
          <svg className="animate-spin h-4 w-4" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
          </svg>
        ) : 'Opslaan'}
      </button>
    </div>
  )
}
