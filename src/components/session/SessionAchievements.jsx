import { useState, useEffect } from 'react'
import { supabase } from '../../supabaseClient'
import { ACHIEVEMENTS } from '../../utils/achievements'
import PlayerAvatar from '../shared/PlayerAvatar'
import AchievementTooltip from '../shared/AchievementTooltip'

// Eén achievement-badge; tikken toont een korte uitleg.
function AchievementChip({ meta, achievementKey, count, isNew }) {
  const [anchorRect, setAnchorRect] = useState(null)
  return (
    <>
      <button
        type="button"
        onClick={(e) => setAnchorRect((prev) => (prev ? null : e.currentTarget.getBoundingClientRect()))}
        className={`inline-flex items-center gap-1 text-xs font-medium rounded-full px-2.5 py-1 border transition-colors ${
          isNew ? 'bg-amber-50 border-amber-300 text-amber-900' : 'bg-white border-gray-200 text-gray-800'
        } hover:border-primary/40`}
      >
        <span>{meta?.icon ?? '🏅'}</span>
        {meta?.label ?? achievementKey}
        {count > 1 && <span className="text-gray-500">×{count}</span>}
        {isNew && <span className="ml-0.5 text-xs font-bold text-amber-700">NIEUW</span>}
      </button>
      <AchievementTooltip anchorRect={anchorRect} onClose={() => setAnchorRect(null)}>
        <p className="font-semibold">
          {meta?.icon} {meta?.label ?? achievementKey}
        </p>
        <p className="text-white/80 mt-0.5">{meta?.description ?? 'Geen uitleg beschikbaar.'}</p>
      </AchievementTooltip>
    </>
  )
}

export default function SessionAchievements({ sessionId, players, nicknames, newAchievements = [] }) {
  const [rows, setRows] = useState([])

  useEffect(() => {
    let cancelled = false
    supabase
      .from('achievements')
      .select('player_id, achievement_key')
      .eq('session_id', sessionId)
      .then(({ data }) => { if (!cancelled) setRows(data ?? []) })
    return () => { cancelled = true }
    // Opnieuw laden zodra er net nieuwe achievements zijn berekend (einde sessie)
  }, [sessionId, newAchievements.length])

  // Net behaalde achievements die (nog) niet in de database-rijen zitten ook tonen
  const all = [...rows]
  newAchievements.forEach((a) => {
    if (!all.some((r) => r.player_id === a.player_id && r.achievement_key === a.achievement_key)) {
      all.push({ player_id: a.player_id, achievement_key: a.achievement_key })
    }
  })

  if (all.length === 0) return null

  const isNew = (playerId, key) =>
    newAchievements.some((a) => a.player_id === playerId && a.achievement_key === key)

  const playerName = (id) => nicknames?.[id]?.trim() || players.find((p) => p.id === id)?.name || '?'

  // per speler, met telling voor achievements die vaker in deze sessie zijn gehaald
  const byPlayer = new Map()
  all.forEach((r) => {
    if (!byPlayer.has(r.player_id)) byPlayer.set(r.player_id, new Map())
    const m = byPlayer.get(r.player_id)
    m.set(r.achievement_key, (m.get(r.achievement_key) || 0) + 1)
  })

  return (
    <div className="card bg-gray-50 p-4 mt-4">
      <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-1">🏅 Achievements deze sessie</p>
      <p className="text-xs text-gray-400 mb-3">Tik op een achievement voor uitleg</p>
      <div className="space-y-3">
        {[...byPlayer.entries()].map(([playerId, keys]) => (
          <div key={playerId} className="flex items-center gap-3">
            <PlayerAvatar player={players.find((p) => p.id === playerId)} size={32} />
            <div className="min-w-0">
              <p className="text-sm font-medium text-gray-800 truncate">{playerName(playerId)}</p>
              <div className="flex flex-wrap gap-1.5 mt-1">
                {[...keys.entries()].map(([key, count]) => (
                  <AchievementChip
                    key={key}
                    achievementKey={key}
                    meta={ACHIEVEMENTS[key]}
                    count={count}
                    isNew={isNew(playerId, key)}
                  />
                ))}
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
