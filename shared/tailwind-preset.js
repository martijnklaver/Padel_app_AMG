// Gedeeld Tailwind-thema voor alle Haarlem Boys-apps (padel, geld, startpagina).
// Eén plek voor de huiskleuren, zodat de apps er hetzelfde uitzien.
export default {
  theme: {
    extend: {
      colors: {
        primary: {
          // knoppen en oranje tekst: 4,9:1 contrast op wit (WCAG AA)
          DEFAULT: '#B85414',
          hover: '#9A4510',
          // de felle huiskleur, alleen voor versiering (iconen, randen, minigames)
          bright: '#EF7D2D',
          light: '#fde8d5',
        },
        plus: '#15803d',
        min: '#dc2626',
      },
    },
  },
}
