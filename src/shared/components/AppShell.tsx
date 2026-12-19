import { Suspense, useLayoutEffect, useEffect, useRef, useState, type ReactNode } from 'react'
import { useLocation } from 'react-router-dom'
import { BottomNav } from './BottomNav'
import { ResumeBar } from './ResumeBar'
import { RestoreSyncBanner } from './RestoreSyncBanner'
import { RestTimerBar } from '@/shared/rest/RestTimerBar'
import { ActionSlot } from './actionSlot'

const TAB_ROOTS = new Set(['/', '/plans', '/history', '/library', '/settings'])

/**
 * Main is the scroll parent for virtualized lists. The bottom controls share
 * one flow so timer, page action, resume and navigation can all coexist.
 */
export function AppShell({ children }: { children: ReactNode }) {
  const { pathname } = useLocation()
  const main = useRef<HTMLElement>(null)
  useLayoutEffect(() => {
    if (main.current) main.current.scrollTop = 0
  }, [pathname])
  const showTabBar = TAB_ROOTS.has(pathname)
  const [slot, setSlot] = useState<HTMLDivElement | null>(null)

  // Mobile keyboards can shrink just the visual viewport. Keep browser zoom
  // independent of layout and allow CSS to handle browsers without this API.
  const shell = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const viewport = window.visualViewport
    const node = shell.current
    if (!viewport || !node) return
    const resize = () => {
      if (viewport.scale === 1 && viewport.height > 0) {
        node.style.setProperty('--visible-height', viewport.height + 'px')
      } else {
        node.style.removeProperty('--visible-height')
      }
    }
    resize()
    viewport.addEventListener('resize', resize)
    return () => viewport.removeEventListener('resize', resize)
  }, [])

  return (
    <div ref={shell} className="app-shell flex flex-col bg-ink text-white">
      <main
        ref={main}
        className="no-scrollbar relative min-h-0 flex-1 overflow-y-auto overflow-x-hidden"
      >
        <RestoreSyncBanner />
        <ActionSlot.Provider value={slot}>
          <div className="mx-auto w-full max-w-md">{children}</div>
        </ActionSlot.Provider>
      </main>
      <footer className="app-controls mx-auto w-full max-w-md flex-none">
        <div className="app-action-stack overflow-y-auto overscroll-contain">
          <RestTimerBar />
          <div ref={setSlot} />
          {showTabBar && pathname !== '/' && (
            <Suspense fallback={null}>
              <ResumeBar />
            </Suspense>
          )}
        </div>
        {showTabBar && <BottomNav />}
      </footer>
    </div>
  )
}
