import { ArrowLeft, Flame, Sparkles } from 'lucide-react'
import type { ReactNode } from 'react'

export function ForgeShell({
  onExit,
  children,
  completed,
  total,
  gradeLabel = 'Kinder workshop',
}: {
  readonly onExit: () => void
  readonly children: ReactNode
  readonly completed: number
  readonly total: number
  readonly gradeLabel?: string
}) {
  return (
    <main className="rf-shell">
      <nav className="rf-nav" aria-label="Game navigation">
        <button className="rf-back" type="button" aria-label="Exit game" onClick={onExit}>
          <ArrowLeft size={18} />
          <span>Ninja Skills</span>
        </button>
        <div className="rf-brand">
          <span>
            <Flame size={21} />
          </span>{' '}
          Radical Forge
        </div>
        <span className="rf-grade">{gradeLabel}</span>
      </nav>
      <div className="rf-content">
        <div className="rf-workshop-bar">
          <span>
            <i /> THE CHARACTER WORKSHOP
          </span>
          <span>
            <Sparkles size={14} /> {completed} / {total} forged
          </span>
        </div>
        {children}
      </div>
      <footer className="rf-footer">
        <Flame size={14} /> Little pieces. Something wonderful.
      </footer>
    </main>
  )
}
