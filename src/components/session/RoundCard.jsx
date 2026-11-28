import { useState, useEffect } from 'react'
import PointsScoreInput from './PointsScoreInput'
import ServerPicker from './ServerPicker'
import { recordServe, serveWeights } from './serve/common'
import { supabase } from '../../supabaseClient'
import GamesScoreInput from './GamesScoreInput'
import GamesSetsScoreInput from './GamesSetsScoreInput'
import PlayerAvatar from '../shared/PlayerAvatar'
import { TeamNames } from '../shared/PlayerName'
import { formatSetDetails } from '../../utils/tournament'

export default function RoundCard({
  title,
  scheduleRows,
  session,
  players,
  matches,
  nicknames,
  onScoreSaved,
  onEdit,
  muted,
  openPickerSignal,
  serveMode = 'games',
  allSchedule = [],
}) {
  const [showPicker, setShowPicker] = useState(false)
  // Na een opgeslagen score meteen het startscherm voor de nieuwe ronde tonen
  useEffect(() => {
    if (openPickerSignal) setShowPicker(true)
  }, [openPickerSignal])
  // Gekozen serveerder per ronde (alleen lokaal, voor deze ronde)
  const [server, setServer] = useState(null) // { round, player }
  const roundNumber = scheduleRows[0]?.round_number
  // Serveerder per ronde uit de database (gezet door elke telefoon)
  const dbServers = {}
  allSchedule.forEach((r) => { if (r.server_id) dbServers[r.round_number] = r.server_id })
  const dbServer = dbServers[roundNumber] ? players.find((p) => p.id === dbServers[roundNumber]) : null
  const currentServer = (server?.round === roundNumber ? server.player : null) ?? dbServer

  const saveServer = async (player) => {
    setServer({ round: roundNumber, player })
    recordServe(session.id, roundNumber, player.id)
    const { error } = await supabase
      .from('schedule')
      .update({ server_id: player.id })
      .eq('session_id', session.id)
      .eq('round_number', roundNumber)
    // kolom nog niet aangemaakt (migratie niet gedraaid)? dan alleen op dit toestel
    if (error) console.warn('Serveerder niet opgeslagen in de database:', error.message)
  }

  const findMatch = (row) =>
    matches.find(
      (m) =>
        m.session_id === session.id &&
        m.round_number === row.round_number &&
        ((m.team1_p1 === row.team1_p1 && m.team1_p2 === row.team1_p2) ||
          (m.team1_p1 === row.team1_p2 && m.team1_p2 === row.team1_p1))
    )

  const sessionPlayers = players.filter((p) => session.player_ids.includes(p.id))
  const playingIds = new Set(
    scheduleRows.flatMap((r) => [r.team1_p1, r.team1_p2, r.team2_p1, r.team2_p2])
  )
  const bench = sessionPlayers.filter((p) => !playingIds.has(p.id))
  const pickerCandidates = scheduleRows[0]
    ? [scheduleRows[0].team1_p1, scheduleRows[0].team1_p2, scheduleRows[0].team2_p1, scheduleRows[0].team2_p2]
        .map((id) => players.find((p) => p.id === id))
        .filter(Boolean)
    : []

  const scoreLabel = (match) => {
    if (!match?.is_completed) return null
    if (session.score_mode === 'games') return match.winner === 1 ? '1 – 0' : '0 – 1'
    return `${match.score_team1} – ${match.score_team2}`
  }

  return (
    <div className={`card ${muted ? 'bg-gray-50 border-gray-200' : 'bg-orange-50 border-orange-200'}`}>
      <div className="flex items-center justify-between gap-2 mb-3">
        <p className="text-xs font-semibold text-gray-400 uppercase tracking-wide">{title}</p>
        {!muted && scheduleRows.length > 0 && (
          <button
            onClick={() => setShowPicker(true)}
            className="shrink-0 text-xs font-semibold px-3 py-1.5 rounded-full bg-white border border-orange-200 text-primary"
          >
            {currentServer ? `🎾 Serveert: ${currentServer.name}` : '🎾 Wie serveert?'}
          </button>
        )}
      </div>

      {showPicker && (
        <ServerPicker
          candidates={pickerCandidates}
          weights={serveWeights(session.id, pickerCandidates, roundNumber, dbServers)}
          extra={bench[0]}
          nicknames={nicknames}
          roundLabel={title}
          autoPick={serveMode === 'auto'}
          onPicked={saveServer}
          onClose={() => setShowPicker(false)}
        />
      )}

      {scheduleRows.map((row) => {
        const match = findMatch(row)
        const done = match?.is_completed

        const p = (id) => players.find((pl) => pl.id === id)
        return (
          <div key={row.id}>
            {done ? (
              <div className="flex items-center gap-2">
                <div className={`flex-1 min-w-0 flex flex-col items-center gap-1 text-sm ${match.winner === 1 ? 'font-semibold text-gray-900' : 'text-gray-500'}`}>
                  <div className="flex gap-1 justify-center">
                    <PlayerAvatar player={p(row.team1_p1)} size={20} />
                    <PlayerAvatar player={p(row.team1_p2)} size={20} />
                  </div>
                  <TeamNames ids={[row.team1_p1, row.team1_p2]} players={players} nicknames={nicknames} />
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  {session.score_mode === 'games_sets' ? (
                    <div className="text-center">
                      <div className="font-bold text-gray-800 text-sm">{formatSetDetails(match.set_details)}</div>
                      <div className="text-xs text-gray-400">{match.score_team1} – {match.score_team2} games</div>
                    </div>
                  ) : (
                    <span className="font-bold text-gray-800 text-sm">{scoreLabel(match)}</span>
                  )}
                  {onEdit && (
                    <button
                      onClick={() => onEdit(match, row)}
                      className="text-xs text-gray-400 hover:text-primary"
                    >
                      ✏️
                    </button>
                  )}
                </div>
                <div className={`flex-1 min-w-0 flex flex-col items-center gap-1 text-sm ${match.winner === 2 ? 'font-semibold text-gray-900' : 'text-gray-500'}`}>
                  <div className="flex gap-1 justify-center">
                    <PlayerAvatar player={p(row.team2_p1)} size={20} />
                    <PlayerAvatar player={p(row.team2_p2)} size={20} />
                  </div>
                  <TeamNames ids={[row.team2_p1, row.team2_p2]} players={players} nicknames={nicknames} />
                </div>
              </div>
            ) : !muted ? (
              session.score_mode === 'points' ? (
                <PointsScoreInput
                  scheduleRow={row}
                  session={session}
                  players={players}
                  nicknames={nicknames}
                  onSaved={onScoreSaved}
                />
              ) : session.score_mode === 'games_sets' ? (
                <GamesSetsScoreInput
                  scheduleRow={row}
                  session={session}
                  players={players}
                  nicknames={nicknames}
                  onSaved={onScoreSaved}
                />
              ) : (
                <GamesScoreInput
                  scheduleRow={row}
                  session={session}
                  players={players}
                  nicknames={nicknames}
                  onSaved={onScoreSaved}
                />
              )
            ) : (
              <div className="flex items-center gap-2 text-sm text-gray-500">
                <div className="flex-1 min-w-0 flex flex-col items-center gap-1">
                  <div className="flex gap-1 justify-center">
                    <PlayerAvatar player={p(row.team1_p1)} size={18} />
                    <PlayerAvatar player={p(row.team1_p2)} size={18} />
                  </div>
                  <TeamNames ids={[row.team1_p1, row.team1_p2]} players={players} nicknames={nicknames} className="text-xs" />
                </div>
                <span className="text-gray-300 shrink-0">vs</span>
                <div className="flex-1 min-w-0 flex flex-col items-center gap-1">
                  <div className="flex gap-1 justify-center">
                    <PlayerAvatar player={p(row.team2_p1)} size={18} />
                    <PlayerAvatar player={p(row.team2_p2)} size={18} />
                  </div>
                  <TeamNames ids={[row.team2_p1, row.team2_p2]} players={players} nicknames={nicknames} className="text-xs" />
                </div>
              </div>
            )}
          </div>
        )
      })}

      {bench.length > 0 && (
        <p className="text-xs text-gray-400 mt-3">
          Bank: {bench.map((p) => p.name).join(', ')}
        </p>
      )}
    </div>
  )
}
