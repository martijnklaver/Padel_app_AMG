import { useState, useEffect } from 'react'
import { supabase, saveMatchPoppers, isDuplicateMatch } from '../../supabaseClient'
import PopperSection from './PopperSection'
import PlayerAvatar from '../shared/PlayerAvatar'
import SetsEditor from './SetsEditor'
import { formatSetDetails } from '../../utils/tournament'

function ScoreRow({ row, session, players, nicknames, onSaved }) {
  const isPoints = session.score_mode === 'points'
  const isGamesSets = session.score_mode === 'games_sets'
  const [s1, setS1] = useState('')
  const [s2, setS2] = useState('')
  const [winner, setWinner] = useState(null)
  const [setsResult, setSetsResult] = useState(null)
  const [saving, setSaving] = useState(false)
  const [poppers, setPoppers] = useState({})

  const playerName = (id) => {
    const nick = nicknames?.[id]
    return nick?.trim() || players.find((p) => p.id === id)?.name || '?'
  }
  const t1 = `${playerName(row.team1_p1)} & ${playerName(row.team1_p2)}`
  const t2 = `${playerName(row.team2_p1)} & ${playerName(row.team2_p2)}`
  const matchPlayerIds = [row.team1_p1, row.team1_p2, row.team2_p1, row.team2_p2]

  const canSave = isGamesSets ? !!setsResult : isPoints ? (s1 !== '' && s2 !== '') : winner !== null

  const handleSave = async () => {
    if (!canSave || saving) return
    setSaving(true)

    const payload = isGamesSets
      ? {
          score_team1: setsResult.score_team1,
          score_team2: setsResult.score_team2,
          winner: setsResult.winner,
          normalized_score_team1: setsResult.normalized_score_team1,
          normalized_score_team2: setsResult.normalized_score_team2,
          set_details: setsResult.setDetails,
        }
      : (() => {
          const n1 = isPoints ? (parseInt(s1) || 0) : (winner === 1 ? 1 : 0)
          const n2 = isPoints ? (parseInt(s2) || 0) : (winner === 2 ? 1 : 0)
          const w = isPoints ? (n1 > n2 ? 1 : n2 > n1 ? 2 : null) : winner
          return {
            score_team1: n1, score_team2: n2,
            winner: w,
            normalized_score_team1: w === 1 ? 1.0 : w === 2 ? 0.0 : 0.5,
            normalized_score_team2: w === 2 ? 1.0 : w === 1 ? 0.0 : 0.5,
          }
        })()

    const { data: match, error: mErr } = await supabase.from('matches').insert({
      session_id: session.id,
      round_number: row.round_number,
      team1_p1: row.team1_p1, team1_p2: row.team1_p2,
      team2_p1: row.team2_p1, team2_p2: row.team2_p2,
      ...payload,
      is_completed: true,
    }).select().single()

    if (!mErr && match) {
      await supabase.from('schedule').update({ is_completed: true }).eq('id', row.id)
      await saveMatchPoppers(match.id, session.id, row, poppers)
      onSaved()
    } else if (isDuplicateMatch(mErr)) {
      // Al ingevoerd (bv. op een ander toestel): alleen de stand verversen
      onSaved({ duplicate: true })
    }
    setSaving(false)
  }

  if (isGamesSets) {
    return (
      <div className="mt-2">
        <div className="flex items-center justify-between text-xs font-medium text-gray-600 mb-1.5">
          <span>{t1}</span>
          <span className="text-gray-300">vs</span>
          <span>{t2}</span>
        </div>
        <SetsEditor setsFormat={session.sets_format} onChange={setSetsResult} />
        <PopperSection
          playerIds={matchPlayerIds}
          players={players}
          nicknames={nicknames}
          counts={poppers}
          onChange={setPoppers}
        />
        <button
          onClick={handleSave}
          disabled={!canSave || saving}
          className="w-full text-xs text-white bg-primary rounded-lg py-1.5 mt-2 hover:bg-primary-hover disabled:opacity-40 flex items-center justify-center"
        >
          {saving ? (
            <svg className="animate-spin h-3 w-3" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
            </svg>
          ) : 'Opslaan'}
        </button>
      </div>
    )
  }

  if (isPoints) {
    return (
      <div className="mt-2">
        <div className="flex items-center gap-2">
          <span className="flex-1 text-right text-xs font-medium text-gray-600 leading-tight">{t1}</span>
          <div className="flex items-center gap-1 shrink-0">
            <input
              type="number" inputMode="numeric" pattern="[0-9]*" min="0" value={s1} onChange={(e) => setS1(e.target.value)}
              placeholder="0"
              className="w-10 h-8 text-sm font-bold text-center border border-gray-200 rounded-lg focus:outline-none focus:border-primary"
              style={{ MozAppearance: 'textfield', appearance: 'textfield' }}
            />
            <span className="text-gray-300 text-xs">–</span>
            <input
              type="number" inputMode="numeric" pattern="[0-9]*" min="0" value={s2} onChange={(e) => setS2(e.target.value)}
              placeholder="0"
              className="w-10 h-8 text-sm font-bold text-center border border-gray-200 rounded-lg focus:outline-none focus:border-primary"
              style={{ MozAppearance: 'textfield', appearance: 'textfield' }}
            />
          </div>
          <span className="flex-1 text-xs font-medium text-gray-600 leading-tight">{t2}</span>
          <button
            onClick={handleSave}
            disabled={!canSave || saving}
            className="shrink-0 text-xs text-white bg-primary rounded-lg px-2 py-1.5 hover:bg-primary-hover disabled:opacity-40 flex items-center justify-center min-w-[52px]"
          >
            {saving ? (
              <svg className="animate-spin h-3 w-3" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
              </svg>
            ) : 'Opslaan'}
          </button>
        </div>
        <PopperSection
          playerIds={matchPlayerIds}
          players={players}
          nicknames={nicknames}
          counts={poppers}
          onChange={setPoppers}
        />
      </div>
    )
  }

  return (
    <div className="mt-2 space-y-1">
      <div className="flex gap-2">
        <button
          onClick={() => setWinner(1)}
          className={`flex-1 text-xs py-1.5 rounded-lg border font-medium transition-colors ${
            winner === 1 ? 'bg-primary text-white border-primary' : 'border-gray-200 text-gray-600 hover:border-primary/40'
          }`}
        >
          {t1}
        </button>
        <button
          onClick={() => setWinner(2)}
          className={`flex-1 text-xs py-1.5 rounded-lg border font-medium transition-colors ${
            winner === 2 ? 'bg-primary text-white border-primary' : 'border-gray-200 text-gray-600 hover:border-primary/40'
          }`}
        >
          {t2}
        </button>
      </div>
      <PopperSection
        playerIds={matchPlayerIds}
        players={players}
        nicknames={nicknames}
        counts={poppers}
        onChange={setPoppers}
      />
      <button
        onClick={handleSave}
        disabled={!canSave || saving}
        className="w-full text-xs text-white bg-primary rounded-lg py-1.5 hover:bg-primary-hover disabled:opacity-40 flex items-center justify-center"
      >
        {saving ? (
          <svg className="animate-spin h-3 w-3" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
          </svg>
        ) : 'Opslaan'}
      </button>
    </div>
  )
}

function InlineEditForm({ match, row, session, players, nicknames, onSaved, onCancel }) {
  const isPoints = session.score_mode === 'points'
  const isGamesSets = session.score_mode === 'games_sets'
  const [s1, setS1] = useState(String(match.score_team1 ?? ''))
  const [s2, setS2] = useState(String(match.score_team2 ?? ''))
  const [selected, setSelected] = useState(match.winner ?? null)
  const [setsResult, setSetsResult] = useState(null)
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const [poppers, setPoppers] = useState({})

  const matchPlayerIds = [row.team1_p1, row.team1_p2, row.team2_p1, row.team2_p2]

  useEffect(() => {
    supabase.from('poppers').select('*').eq('match_id', match.id).then(({ data }) => {
      const c = {}
      ;(data ?? []).forEach(p => { c[p.player_id] = p.count })
      setPoppers(c)
    })
  }, [match.id])

  const playerName = (id) => {
    const nick = nicknames?.[id]
    return nick?.trim() || players.find((p) => p.id === id)?.name || '?'
  }
  const t1 = `${playerName(row.team1_p1)} & ${playerName(row.team1_p2)}`
  const t2 = `${playerName(row.team2_p1)} & ${playerName(row.team2_p2)}`

  const n1 = parseInt(s1) || 0
  const n2 = parseInt(s2) || 0
  const showWarn = isPoints && s1 !== '' && s2 !== '' && n1 + n2 !== session.points_per_match

  const handleSave = async () => {
    if (saving) return
    setSaving(true)

    let payload
    if (isGamesSets) {
      if (!setsResult) { setSaving(false); return }
      payload = {
        score_team1: setsResult.score_team1, score_team2: setsResult.score_team2,
        winner: setsResult.winner,
        normalized_score_team1: setsResult.normalized_score_team1,
        normalized_score_team2: setsResult.normalized_score_team2,
        set_details: setsResult.setDetails,
      }
    } else {
      let winner, score1, score2
      if (isPoints) {
        if (s1 === '' || s2 === '') { setSaving(false); return }
        winner = n1 > n2 ? 1 : n2 > n1 ? 2 : null
        score1 = n1; score2 = n2
      } else {
        if (!selected) { setSaving(false); return }
        winner = selected
        score1 = winner === 1 ? 1 : 0
        score2 = winner === 2 ? 1 : 0
      }
      payload = {
        score_team1: score1, score_team2: score2,
        winner,
        normalized_score_team1: winner === 1 ? 1.0 : winner === 2 ? 0.0 : 0.5,
        normalized_score_team2: winner === 2 ? 1.0 : winner === 1 ? 0.0 : 0.5,
      }
    }

    const { error } = await supabase
      .from('matches')
      .update(payload)
      .eq('id', match.id)

    if (!error) {
      await saveMatchPoppers(match.id, session.id, row, poppers)
      setSaved(true)
      setTimeout(onSaved, 800)
    }
    setSaving(false)
  }

  if (saved) {
    return <p className="text-xs text-green-600 text-center py-1 mt-1">Score bijgewerkt ✓</p>
  }

  if (isGamesSets) {
    return (
      <div className="mt-1 border-t border-gray-100 pt-2">
        <SetsEditor setsFormat={session.sets_format} initialSetDetails={match.set_details} onChange={setSetsResult} />
        <PopperSection
          playerIds={matchPlayerIds}
          players={players}
          nicknames={nicknames}
          counts={poppers}
          onChange={setPoppers}
        />
        <div className="flex gap-1 justify-end mt-2">
          <button onClick={onCancel} className="text-xs px-2 py-1.5 rounded-lg border border-gray-200 text-gray-500 hover:bg-gray-50">
            Annuleren
          </button>
          <button
            onClick={handleSave}
            disabled={saving || !setsResult}
            className="text-xs text-white bg-primary rounded-lg px-2 py-1.5 hover:bg-primary-hover disabled:opacity-40 flex items-center justify-center min-w-[52px]"
          >
            {saving ? (
              <svg className="animate-spin h-3 w-3" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
              </svg>
            ) : 'Opslaan'}
          </button>
        </div>
      </div>
    )
  }

  if (isPoints) {
    return (
      <div className="mt-1 border-t border-gray-100 pt-2">
        <div className="flex items-center gap-2">
          <input
            type="number" inputMode="numeric" pattern="[0-9]*" min="0" value={s1} onChange={(e) => setS1(e.target.value)}
            className="w-10 h-9 text-sm font-bold text-center border border-gray-200 rounded-lg focus:outline-none focus:border-primary"
            style={{ MozAppearance: 'textfield', appearance: 'textfield' }}
          />
          <span className="text-gray-300 text-xs">–</span>
          <input
            type="number" inputMode="numeric" pattern="[0-9]*" min="0" value={s2} onChange={(e) => setS2(e.target.value)}
            className="w-10 h-9 text-sm font-bold text-center border border-gray-200 rounded-lg focus:outline-none focus:border-primary"
            style={{ MozAppearance: 'textfield', appearance: 'textfield' }}
          />
          <div className="flex gap-1 ml-auto">
            <button onClick={onCancel} className="text-xs px-2 py-1.5 rounded-lg border border-gray-200 text-gray-500 hover:bg-gray-50">
              Annuleren
            </button>
            <button
              onClick={handleSave}
              disabled={saving || s1 === '' || s2 === ''}
              className="text-xs text-white bg-primary rounded-lg px-2 py-1.5 hover:bg-primary-hover disabled:opacity-40 flex items-center justify-center min-w-[52px]"
            >
              {saving ? (
                <svg className="animate-spin h-3 w-3" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                </svg>
              ) : 'Opslaan'}
            </button>
          </div>
        </div>
        {showWarn && (
          <p className="text-amber-500 text-xs text-center mt-1">
            Som is {n1 + n2}, verwacht {session.points_per_match}
          </p>
        )}
        <PopperSection
          playerIds={matchPlayerIds}
          players={players}
          nicknames={nicknames}
          counts={poppers}
          onChange={setPoppers}
        />
      </div>
    )
  }

  return (
    <div className="mt-1 border-t border-gray-100 pt-2 space-y-1">
      <div className="flex gap-2">
        <button
          onClick={() => setSelected(1)}
          className={`flex-1 text-xs py-1.5 rounded-lg border font-medium transition-colors ${
            selected === 1 ? 'bg-primary text-white border-primary' : 'border-gray-200 text-gray-600 hover:border-primary/40'
          }`}
        >
          {t1}
        </button>
        <button
          onClick={() => setSelected(2)}
          className={`flex-1 text-xs py-1.5 rounded-lg border font-medium transition-colors ${
            selected === 2 ? 'bg-primary text-white border-primary' : 'border-gray-200 text-gray-600 hover:border-primary/40'
          }`}
        >
          {t2}
        </button>
      </div>
      <PopperSection
        playerIds={matchPlayerIds}
        players={players}
        nicknames={nicknames}
        counts={poppers}
        onChange={setPoppers}
      />
      <div className="flex gap-1 justify-end">
        <button onClick={onCancel} className="text-xs px-2 py-1.5 rounded-lg border border-gray-200 text-gray-500 hover:bg-gray-50">
          Annuleren
        </button>
        <button
          onClick={handleSave}
          disabled={saving || !selected}
          className="text-xs text-white bg-primary rounded-lg px-2 py-1.5 hover:bg-primary-hover disabled:opacity-40 flex items-center justify-center min-w-[52px]"
        >
          {saving ? (
            <svg className="animate-spin h-3 w-3" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
            </svg>
          ) : 'Opslaan'}
        </button>
      </div>
    </div>
  )
}

export default function ScheduleAccordion({ schedule, matches, players, session, nicknames, onScoreSaved, onEdit }) {
  const [open, setOpen] = useState(false)
  const [editingMatchId, setEditingMatchId] = useState(null)

  const playerName = (id) => {
    const nick = nicknames?.[id]
    return nick?.trim() || players.find((p) => p.id === id)?.name || '?'
  }
  const rounds = [...new Set(schedule.map((r) => r.round_number))].sort((a, b) => a - b)

  const findMatch = (row) =>
    matches.find(
      (m) =>
        m.is_completed &&
        m.session_id === session.id &&
        m.round_number === row.round_number &&
        ((m.team1_p1 === row.team1_p1 && m.team1_p2 === row.team1_p2) ||
          (m.team1_p1 === row.team1_p2 && m.team1_p2 === row.team1_p1))
    )

  const scoreStr = (m) => {
    if (!m) return null
    if (session.score_mode === 'games') return m.winner === 1 ? '1 – 0' : '0 – 1'
    return `${m.score_team1} – ${m.score_team2}`
  }

  const handleEditClick = (match, row) => {
    if (onEdit) {
      onEdit(match, row)
    } else {
      setEditingMatchId(editingMatchId === match.id ? null : match.id)
    }
  }

  return (
    <div className="card mt-3">
      <button
        onClick={() => setOpen((v) => !v)}
        className="w-full flex items-center justify-between text-sm font-semibold text-gray-700"
      >
        <span>Volledig schema</span>
        <span className="text-gray-400">{open ? '▲' : '▼'}</span>
      </button>

      {open && (
        <div className="mt-3 space-y-3">
          {rounds.map((roundNum) => {
            const rows = schedule.filter((r) => r.round_number === roundNum)
            const isCurrent = rows.some((r) => r.is_current)
            const isDone = rows.every((r) => r.is_completed)

            const borderCls = isDone ? 'border-green-200' : isCurrent ? 'border-primary/40' : 'border-gray-100'
            const bgCls = isDone ? 'bg-green-50' : isCurrent ? 'bg-primary/5' : 'bg-gray-50'

            return (
              <div key={roundNum} className={`rounded-lg p-3 border ${borderCls} ${bgCls}`}>
                <div className="flex items-center gap-2 mb-2">
                  <span className="text-xs font-semibold text-gray-500">Ronde {roundNum}</span>
                  {isDone && <span className="text-xs text-green-600 font-medium">✓ Gespeeld</span>}
                  {isCurrent && !isDone && <span className="text-xs text-primary font-medium">← Bezig</span>}
                </div>

                {rows.map((row) => {
                  const match = findMatch(row)
                  const done = row.is_completed && match

                  return (
                    <div key={row.id}>
                      {done ? (
                        <>
                          <div className="text-xs text-gray-700 flex items-center justify-between gap-1">
                            <div className="flex items-center gap-1 flex-wrap min-w-0">
                              <span className={`flex items-center gap-0.5 ${match.winner === 1 ? 'font-semibold' : ''}`}>
                                <PlayerAvatar player={players.find(p => p.id === row.team1_p1)} size={14} />
                                {playerName(row.team1_p1)}
                                <span className="text-gray-300 mx-0.5">·</span>
                                <PlayerAvatar player={players.find(p => p.id === row.team1_p2)} size={14} />
                                {playerName(row.team1_p2)}
                              </span>
                              <span className="text-gray-300 mx-0.5">vs</span>
                              <span className={`flex items-center gap-0.5 ${match.winner === 2 ? 'font-semibold' : ''}`}>
                                <PlayerAvatar player={players.find(p => p.id === row.team2_p1)} size={14} />
                                {playerName(row.team2_p1)}
                                <span className="text-gray-300 mx-0.5">·</span>
                                <PlayerAvatar player={players.find(p => p.id === row.team2_p2)} size={14} />
                                {playerName(row.team2_p2)}
                              </span>
                            </div>
                            <div className="flex items-center gap-1 shrink-0">
                              {session.score_mode === 'games_sets' ? (
                                <div className="text-right">
                                  <div className="font-semibold text-gray-600">{formatSetDetails(match.set_details)}</div>
                                  <div className="text-xs text-gray-400">{match.score_team1} – {match.score_team2} games</div>
                                </div>
                              ) : (
                                <span className="font-semibold text-gray-600">{scoreStr(match)}</span>
                              )}
                              <button
                                onClick={() => handleEditClick(match, row)}
                                className="text-gray-400 hover:text-primary ml-1"
                              >
                                ✏️
                              </button>
                            </div>
                          </div>
                          {!onEdit && editingMatchId === match.id && (
                            <InlineEditForm
                              match={match}
                              row={row}
                              session={session}
                              players={players}
                              nicknames={nicknames}
                              onSaved={() => { setEditingMatchId(null); onScoreSaved({ quiet: true }) }}
                              onCancel={() => setEditingMatchId(null)}
                            />
                          )}
                        </>
                      ) : (
                        <ScoreRow
                          row={row}
                          session={session}
                          players={players}
                          nicknames={nicknames}
                          onSaved={onScoreSaved}
                        />
                      )}
                    </div>
                  )
                })}
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
