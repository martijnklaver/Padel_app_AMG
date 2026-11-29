// Fotobibliotheek: alle bonnetjes van een lijst in een raster, nieuwste eerst
import { useState } from 'react'
import { navigate } from '../router'
import { Empty, niceDate } from '../ui/ui'
import { Lightbox, Photo } from '../ui/media'
import type { Transaction } from '../lib/types'

export default function PhotosTab({ txs }: { txs: Transaction[] }) {
  const photos = txs
    .flatMap((t) => t.attachments.map((a) => ({ ...a, tx: t })))
    .sort((a, b) => b.tx.date.localeCompare(a.tx.date) || b.created_at.localeCompare(a.created_at))
  const [open, setOpen] = useState<(typeof photos)[number] | null>(null)

  if (!photos.length)
    return (
      <Empty icon="📷" title="Nog geen bonnetjes">
        Voeg bij een uitgave een foto van het bonnetje toe, dan staat hij hier.
      </Empty>
    )

  return (
    <>
      <div className="grid grid-cols-3 gap-1.5">
        {photos.map((p) => (
          <div key={p.id} className="relative">
            <Photo path={p.path} alt={`Bonnetje ${p.tx.description}`} className="aspect-square rounded-xl w-full" onClick={() => setOpen(p)} />
            <span className="absolute bottom-1 left-1 right-1 text-[11px] font-semibold text-white bg-black/55 rounded-md px-1.5 py-0.5 truncate pointer-events-none">
              {p.tx.description || 'Zonder omschrijving'}
            </span>
          </div>
        ))}
      </div>
      <Lightbox path={open?.path ?? null} alt={`Bonnetje ${open?.tx.description ?? ''}`} onClose={() => setOpen(null)}>
        {open && (
          <button
            onClick={() => navigate(`/lijst/${open.tx.list_id}/t/${open.tx.id}`)}
            className="text-white text-sm font-semibold rounded-full bg-white/15 px-4 min-h-[44px] mr-auto ml-2 text-left"
          >
            {open.tx.description || 'Transactie'} · {niceDate(open.tx.date)} →
          </button>
        )}
      </Lightbox>
    </>
  )
}
