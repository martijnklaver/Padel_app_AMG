// Bevestigen in de eigen stijl van de app (in plaats van de grijze browserpopup):
//   const confirm = useConfirm()
//   if (await confirm({ title: 'Verwijderen?', confirmLabel: 'Verwijder', danger: true })) …
import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from 'react'
import { Button, Sheet } from './ui'

type Options = { title: string; body?: ReactNode; confirmLabel?: string; danger?: boolean }
type Confirm = (o: Options) => Promise<boolean>

const ConfirmContext = createContext<Confirm>(async () => false)
export const useConfirm = () => useContext(ConfirmContext)

export function ConfirmProvider({ children }: { children: ReactNode }) {
  const [opts, setOpts] = useState<Options | null>(null)
  const resolver = useRef<(v: boolean) => void>()

  const confirm = useCallback<Confirm>(
    (o) =>
      new Promise<boolean>((resolve) => {
        resolver.current = resolve
        setOpts(o)
      }),
    []
  )
  const close = useCallback((v: boolean) => {
    resolver.current?.(v)
    resolver.current = undefined
    setOpts(null)
  }, [])

  return (
    <ConfirmContext.Provider value={confirm}>
      {children}
      <Sheet open={!!opts} onClose={() => close(false)} title={opts?.title ?? ''}>
        {opts?.body && <div className="text-gray-600 mb-5">{opts.body}</div>}
        <div className="flex gap-2">
          <Button kind="ghost" className="flex-1" onClick={() => close(false)}>
            Annuleer
          </Button>
          <Button
            autoFocus
            className={`flex-1 ${opts?.danger ? '!bg-min !text-white' : ''}`}
            onClick={() => close(true)}
          >
            {opts?.confirmLabel ?? 'Ja'}
          </Button>
        </div>
      </Sheet>
    </ConfirmContext.Provider>
  )
}
