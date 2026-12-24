import { lazy, Suspense, useState } from 'react'
import { createPortal } from 'react-dom'
import { Sparkle } from '@phosphor-icons/react/dist/csr/Sparkle'
import type { Source } from './Assistant'
import './assistant.css'

export const AssistantDialog = lazy(() => import('./Assistant'))

export function Assistant(props: Source) {
  const [open, setOpen] = useState(false)
  if (!window.forma?.chat) return null
  return (
    <>
      <button title="ChatGPT ile düzenle" className="ai-trigger" onClick={() => setOpen(true)}>
        <Sparkle weight="fill" />
        ChatGPT
      </button>
      {open &&
        createPortal(
          <Suspense
            fallback={
              <div className="toast" role="status">
                Asistan açılıyor…
              </div>
            }
          >
            <AssistantDialog doc={props} dismiss={() => setOpen(false)} />
          </Suspense>,
          document.body,
        )}
    </>
  )
}
