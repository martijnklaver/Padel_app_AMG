// Toont de echte naam van een speler, met de sessie-bijnaam klein eronder
// tussen aanhalingstekens. Zo zie je tijdens het spelen meteen wie er aan de beurt is,
// terwijl de bijnamen er nog steeds bij staan.

export function getNickname(id, players, nicknames) {
  const nick = nicknames?.[id]?.trim()
  const name = players.find((p) => p.id === id)?.name
  return nick && nick !== name ? nick : null
}

export function PlayerName({ id, players, nicknames, className = '', align = 'center', truncate = false }) {
  const name = players.find((p) => p.id === id)?.name || '?'
  const nick = getNickname(id, players, nicknames)
  const alignClass = align === 'left' ? 'text-left' : 'text-center'
  // truncate: één regel met … (voor krappe plekken); anders netjes per woord afbreken
  const wrap = truncate ? 'truncate' : 'break-words'

  return (
    <span className={`flex flex-col min-w-0 ${alignClass} ${className}`}>
      <span className={`leading-tight ${wrap}`}>{name}</span>
      {nick && (
        <span className={`text-xs font-normal italic text-gray-400 leading-tight ${wrap}`}>
          "{nick}"
        </span>
      )}
    </span>
  )
}

// Twee spelers van een team onder elkaar (smal genoeg voor mobiel).
export function TeamNames({ ids, players, nicknames, className = '', truncate = true }) {
  return (
    <span className={`flex flex-col items-center gap-1 w-full min-w-0 ${className}`}>
      {ids.map((id) => (
        <PlayerName key={id} id={id} players={players} nicknames={nicknames} truncate={truncate} className="w-full" />
      ))}
    </span>
  )
}
