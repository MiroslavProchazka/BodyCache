import { Component, type ReactNode } from 'react'
import { useLocation, Link } from 'react-router-dom'

// A failed lazy import is cached by React for this page. Keep navigation
// mounted so a failed route doesn't take the rest of the app down with it.
class PageError extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  render() {
    if (!this.state.failed) return this.props.children
    return (
      <section role="alert" className="px-gutter py-8">
        <h1 className="mb-2 font-display text-xl font-bold">This page didn’t open</h1>
        <p className="text-sm text-soft">
          Check your connection before reloading. Unsaved changes on this page may be lost.
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          <Link to="/" className="rounded-control bg-surface px-4 py-3 text-accent">
            Today
          </Link>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="rounded-control bg-accent px-4 py-3 font-semibold text-ink"
          >
            Reload app
          </button>
        </div>
      </section>
    )
  }
}

export function PageBoundary({ children }: { children: ReactNode }) {
  const location = useLocation()
  return <PageError key={location.pathname}>{children}</PageError>
}
