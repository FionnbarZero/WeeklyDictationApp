import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { APP_VERSION } from '../releaseMetadata.ts'
import {
  captureScreenContext,
  clearProblemReports,
  exportProblemReports,
  type ProblemReport,
  problemReportsEmailUrl,
  REPORT_CATEGORIES,
  type ReportCategory,
  readProblemReports,
  saveProblemReport,
} from './problemReports.ts'
import './preview.css'
import { pauseForReport } from '../activity/activityLifecycle.ts'
import { compactParentPreview as compact } from '../regressionPreview/compactParentPolicy.ts'
import { useAcademyBack } from '../activity/academyBack.ts'

export function ProblemReporter({ grade }: { grade?: string }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const launcher = useRef<HTMLButtonElement>(null)
  const resume = useRef<(() => void) | null>(null)
  const [fallback, setFallback] = useState(false)
  const [visible, setVisible] = useState(false)
  const open = () => {
    const element = dialog.current
    if (!element) return
    const openFirst = !element.hasAttribute('open')
    if (openFirst) {
      try {
        element.showModal()
      } catch {
        // Keep the same form and pause behavior on browsers where native
        // dialogs are unavailable or the browser refuses to open one.
        setFallback(true)
      }
    }
    resume.current ||= pauseForReport()
    setVisible(true)
    // Focus a control above the form so opening it does not summon the iPad keyboard.
    window.requestAnimationFrame(() => {
      if (dialog.current?.hasAttribute('open'))
        dialog.current.querySelector<HTMLElement>('h1')?.focus({ preventScroll: true })
    })
  }
  const release = () => {
    resume.current?.()
    resume.current = null
  }
  useEffect(() => release, [])
  const [draft, setDraft] = useState<ProblemReport | null>(null)
  const [saved, setSaved] = useState(false)
  const [reports, setReports] = useState<ProblemReport[]>([])
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const [finishing, setFinishing] = useState(false)
  const [confirmingClear, setConfirmingClear] = useState(false)
  const cancelClearButton = useRef<HTMLButtonElement>(null)
  const clearButton = useRef<HTMLButtonElement>(null)
  const defaultLauncherHost =
    document.getElementById('problem-reporter-controls') ||
    document.getElementById('problem-reporter-root') ||
    document.body
  const [launcherHost, setLauncherHost] = useState<HTMLElement>(compact ? document.body : defaultLauncherHost)
  const [finishHost, setFinishHost] = useState<HTMLElement | null>(null)
  const [unreadableCount, setUnreadableCount] = useState(0)

  useEffect(() => {
    if (confirmingClear) cancelClearButton.current?.focus()
  }, [confirmingClear])

  function loadReports() {
    let count = 0
    const all = readProblemReports(localStorage, () => count++)
    setUnreadableCount(count)
    setReports(all)
    return all
  }

  useEffect(() => {
    const update = () => {
      if (compact) setFinishHost(document.getElementById('compact-parent-report-controls'))
      // A fixed button outside a native modal is inert, regardless of z-index.
      // Move the same launcher inside the active modal without closing the activity.
      const modals = [...document.querySelectorAll<HTMLDialogElement>('dialog[open]')]
      if (dialog.current?.hasAttribute('open')) return
      setLauncherHost(modals[modals.length - 1] || defaultLauncherHost)
    }
    const observer = new MutationObserver(update)
    observer.observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['open'] })
    update()
    return () => observer.disconnect()
  }, [defaultLauncherHost])

  function begin() {
    setFinishing(false)
    setDraft({
      schema: 1,
      id: crypto.randomUUID(),
      capturedAt: new Date().toISOString(),
      savedAt: '',
      category: 'Something looks wrong',
      description: '',
      context: {
        grade:
          grade ||
          ({ kindergarten: 'Kindergarten', grade2: 'Grade 2', grade5: 'Grade 5' } as Record<string, string>)[
            new URLSearchParams(location.search).get('grade') || 'kindergarten'
          ] ||
          'unavailable',
        ...captureScreenContext(document),
        appVersion: APP_VERSION,
        previewBundle: new URL(import.meta.url).pathname,
        browser: navigator.userAgent,
        viewport: `${innerWidth} × ${innerHeight}`,
        online: String(navigator.onLine),
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      },
    })
    setSaved(false)
    setNotice('')
    setError('')
    try {
      loadReports()
    } catch {
      setReports([])
      setUnreadableCount(0)
      setError('Saved reports could not be read. Nothing was deleted. You can still describe and copy this problem.')
    }
    open()
  }

  function close() {
    setConfirmingClear(false)
    setVisible(false)
    if (fallback) setFallback(false)
    else dialog.current?.close()
    release()
    if (fallback) window.requestAnimationFrame(() => launcher.current?.focus())
    else launcher.current?.focus()
  }
  function cancelClear() {
    setConfirmingClear(false)
    window.requestAnimationFrame(() => clearButton.current?.focus())
  }

  function back() {
    if (confirmingClear) cancelClear()
    else close()
  }

  useAcademyBack(visible, 80, back)

  useEffect(() => {
    if (!fallback) return
    function retainFocus(event: FocusEvent) {
      const element = dialog.current
      if (element && !element.contains(event.target as Node)) {
        element.querySelector<HTMLElement>('h1')?.focus({ preventScroll: true })
      }
    }
    document.addEventListener('focusin', retainFocus)
    return () => document.removeEventListener('focusin', retainFocus)
  }, [fallback])

  function save() {
    if (!draft) return
    // Use one timestamp for a retried write whose read-back may have failed.
    const report = { ...draft, savedAt: draft.savedAt || new Date().toISOString() }
    setDraft(report)
    try {
      saveProblemReport(localStorage, report)
      setSaved(true)
      setReports((current) => [report, ...current.filter((item) => item.id !== report.id)])
      setError('')
      setNotice(
        'Saved on this device—not sent. Keep reporting as you play, then choose Finish session & email reports to send them together.',
      )
    } catch {
      setError(
        'Could not save on this device. Your description is still here. Use Copy this report to keep it elsewhere.',
      )
    }
  }

  async function copy() {
    if (!draft?.description.trim()) {
      setError('Please describe the problem first.')
      return
    }
    try {
      await navigator.clipboard.writeText(exportProblemReports([draft]))
      setError('')
      setNotice('Copied. Paste this report into our chat. It has not been sent automatically.')
    } catch {
      setError('Clipboard access is unavailable. Select and copy the report text below.')
    }
  }

  function finish() {
    setError('')
    setNotice('')
    if (draft && !saved && draft.description.trim()) {
      setFinishing(false)
      setNotice(
        'Save this unfinished report first, then choose Finish session & email reports again. Your activity and scores are unchanged.',
      )
    } else {
      setFinishing(true)
      try {
        loadReports()
      } catch {
        setError('Saved reports could not be read. Nothing was deleted.')
        setReports([])
        setUnreadableCount(0)
      }
    }
    open()
  }

  async function emailSaved() {
    // Re-read at send time so another tab's saved reports are included too.
    let all: ProblemReport[]
    try {
      all = loadReports()
    } catch {
      setError('Saved reports could not be read. Nothing was deleted.')
      return
    }
    if (!all.length) {
      setNotice('There are no saved reports to email.')
      return
    }
    const file = new File([exportProblemReports(all)], 'weekly-dictation-problems.json', { type: 'application/json' })
    try {
      if (navigator.share && navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title: 'Weekly Dictation problem reports' })
        setNotice(
          'Reports handed to your sharing app. Complete sending there. All reports are still saved on this device.',
        )
        return
      }
    } catch {
      setNotice(
        'Sharing was cancelled or unavailable. Reports are still saved. Use Export saved reports to get the file.',
      )
      return
    }
    const url = problemReportsEmailUrl(all)
    if (url.length > 8000) {
      if (download())
        setNotice(
          'This batch is too large for a reliable email draft. A reports-file download was requested; attach the file to an email to yourself. All reports remain saved.',
        )
      return
    }
    setNotice(
      'Opening one email draft with all saved reports. Address it to yourself and press Send. If no draft opens or text is missing, export the reports file and attach it. Nothing has been sent automatically.',
    )
    window.location.href = url
  }

  function download() {
    try {
      const all = loadReports()
      if (!all.length) throw new Error('No saved reports')
      const url = URL.createObjectURL(new Blob([exportProblemReports(all)], { type: 'application/json' }))
      const link = document.createElement('a')
      link.href = url
      link.download = `weekly-dictation-problems-${new Date().toISOString().slice(0, 10)}.json`
      link.click()
      window.setTimeout(() => URL.revokeObjectURL(url), 30_000)
      setError('')
      setNotice(`Exported ${all.length} saved report(s). Attach the file in our chat. Reports remain on this device.`)
      return true
    } catch {
      setError('Saved reports could not be exported. Nothing was deleted. You can still copy this report.')
      return false
    }
  }

  function clearSavedReports() {
    setConfirmingClear(false)
    setNotice('')
    setError('')
    try {
      clearProblemReports(localStorage)
      setReports([])
      setUnreadableCount(0)
      setDraft(null)
      setSaved(false)
      setNotice('Saved reports cleared from this browser.')
    } catch {
      try {
        loadReports()
      } catch {
        // Keep the previous count available so the user can retry.
      }
      setError('Some saved reports may still be here. Try clearing them again.')
    }
    dialog.current?.querySelector<HTMLElement>('h1')?.focus({ preventScroll: true })
  }

  const reportHost = (fallback && launcherHost.closest('dialog[open]')) || document.body
  return (
    <>
      {createPortal(
        <div className={`beta-report-launcher-group${compact ? ' beta-report-launcher-group--compact' : ''}`}>
          <button
            className="beta-report-launcher"
            ref={launcher}
            onClick={() => {
              setFinishing(false)
              if (draft && !saved && draft.description.trim()) open()
              else begin()
            }}
          >
            Report a problem
          </button>
          {!compact && (
            <button className="beta-report-finish" onClick={finish}>
              Finish session &amp; email reports
            </button>
          )}
        </div>,
        launcherHost,
      )}
      {compact &&
        finishHost &&
        createPortal(
          <button className="beta-report-finish" onClick={finish}>
            Finish session &amp; email reports
          </button>,
          finishHost,
        )}
      {fallback && createPortal(<div className="beta-report-fallback-backdrop" aria-hidden="true" />, reportHost)}
      {createPortal(
        <dialog
          className="beta-report-dialog"
          data-problem-reporter="true"
          data-report-fallback={fallback || undefined}
          open={fallback || undefined}
          ref={dialog}
          role="dialog"
          aria-modal="true"
          aria-labelledby="beta-report-title"
          onClose={() => {
            if (!dialog.current?.hasAttribute('open')) {
              setVisible(false)
              setConfirmingClear(false)
              release()
            }
          }}
          onKeyDown={(event) => {
            if (fallback && event.key === 'Escape') {
              event.preventDefault()
              back()
            }
          }}
          onCancel={(event) => {
            event.preventDefault()
            back()
          }}
        >
          <header className="beta-report-heading">
            <h1 id="beta-report-title" tabIndex={-1}>
              {finishing ? 'Finish session & email reports' : 'Report a problem'}
            </h1>
            <button type="button" onClick={close}>
              Close and return
            </button>
          </header>
          {!finishing && (
            <>
              <p>
                {draft?.context.grade} · {draft?.context.game || draft?.context.activity || draft?.context.screen}
              </p>
              <p>
                Your activity is paused while this form is open. Close it to continue from the same place. An
                interrupted recording is discarded so you can record that prompt again.
              </p>
              <p>
                Reports stay in this browser until you email, copy, or export them. No names, answers, screenshots, or
                recordings are collected automatically. Please leave personal information out of your description.
              </p>
              <form
                onSubmit={(event) => {
                  event.preventDefault()
                  save()
                }}
              >
                <label>
                  What kind of problem?
                  <select
                    disabled={saved}
                    value={draft?.category}
                    onChange={(event) =>
                      setDraft(
                        (value) => value && { ...value, savedAt: '', category: event.target.value as ReportCategory },
                      )
                    }
                  >
                    {REPORT_CATEGORIES.map((category) => (
                      <option key={category}>{category}</option>
                    ))}
                  </select>
                </label>
                <label>
                  What did you see or hear?
                  <textarea
                    required
                    maxLength={4000}
                    rows={5}
                    readOnly={saved}
                    value={draft?.description || ''}
                    placeholder="What happened? What did you expect?"
                    onChange={(event) =>
                      setDraft((value) => value && { ...value, savedAt: '', description: event.target.value })
                    }
                  />
                </label>
                <details>
                  <summary>Included screen details</summary>
                  <pre>{JSON.stringify(draft?.context, null, 2)}</pre>
                </details>
                {error && <p role="alert">{error}</p>}
                <p role="status">{notice}</p>
                <div className="beta-report-actions">
                  <button type="submit" disabled={saved || !draft?.description.trim()}>
                    {saved ? 'Saved on this device' : 'Save report on this device'}
                  </button>
                  <button type="button" disabled={!draft?.description.trim()} onClick={() => void copy()}>
                    Copy this report
                  </button>
                  {saved && (
                    <button type="button" onClick={begin}>
                      Report another problem
                    </button>
                  )}
                  <button type="button" onClick={finish}>
                    Finish session &amp; email reports
                  </button>
                </div>
              </form>
            </>
          )}
          {finishing && (
            <>
              <p>
                Send all saved reports together when you are done playing. Choose your email app, address the message to
                yourself, and press Send. This includes reports from earlier visits that are still saved; nothing is
                marked sent or deleted.
              </p>
              <p>
                Your activity and scores are unchanged. Reports contain your descriptions and screen details, not
                recordings or child answers.
              </p>
              {error && <p role="alert">{error}</p>}
              <p role="status">{notice}</p>
              <button type="button" disabled={!reports.length || confirmingClear} onClick={() => void emailSaved()}>
                Email all saved reports together
              </button>
            </>
          )}
          <hr />
          {unreadableCount > 0 && (
            <p role="status">
              {unreadableCount} older report(s) could not be read. They are still on this device. You can save and
              export the other reports.
            </p>
          )}
          <p>{reports.length} saved report(s) in this browser. Export includes all grades and your descriptions.</p>
          <div className="beta-report-actions">
            <button type="button" disabled={!reports.length || confirmingClear} onClick={download}>
              Export saved reports
            </button>
            {finishing && !confirmingClear && (
              <button
                type="button"
                ref={clearButton}
                disabled={!reports.length && !unreadableCount}
                onClick={() => setConfirmingClear(true)}
              >
                Clear saved reports
              </button>
            )}
          </div>
          {confirmingClear && (
            <section aria-labelledby="beta-clear-reports-title">
              <h2 id="beta-clear-reports-title">Clear saved reports?</h2>
              <p>This permanently deletes saved reports for every grade in this browser.</p>
              <div className="beta-report-actions">
                <button type="button" ref={cancelClearButton} onClick={cancelClear}>
                  Cancel
                </button>
                <button type="button" onClick={clearSavedReports}>
                  Delete all saved reports
                </button>
              </div>
            </section>
          )}
          {!finishing && draft?.description.trim() && (
            <details>
              <summary>Report text for manual copying</summary>
              <textarea
                aria-label="Report text for manual copying"
                readOnly
                rows={8}
                value={exportProblemReports([draft])}
              />
            </details>
          )}
        </dialog>,
        reportHost,
      )}
    </>
  )
}
