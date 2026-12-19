import { useState, useRef, useEffect } from 'react'
import { Copy, Download, Lock, Upload } from 'lucide-react'
import { ConfirmSheet } from '@/shared/components/ConfirmSheet'
import { Overline } from '@/shared/components/Overline'
import { MAX_BACKUP_BYTES } from './backup'
import { useDataTransfer, type DataTransfer } from './useDataTransfer'
import { DataRow } from './DataRow'
import type { TransferJob } from './transfer.worker'

type Preview = Awaited<ReturnType<DataTransfer['prepareImport']>>
type Dialog =
  | { kind: 'encrypt' }
  | { kind: 'unlock'; file: File }
  | { kind: 'merge'; preview: Preview }
const lastKey = 'bodycache:last-export'
function lastExport() {
  try {
    return localStorage.getItem(lastKey)
  } catch {
    return null
  }
}

async function transform(job: TransferJob) {
  const worker = new Worker(new URL('./transfer.worker.ts', import.meta.url), { type: 'module' })
  try {
    return await new Promise<Blob>((resolve, reject) => {
      const fail = () =>
        reject(
          new Error(
            typeof job.data === 'string'
              ? 'Encryption failed. Check available memory.'
              : 'Could not unlock this backup. Check your password and file.',
          ),
        )
      worker.onerror = fail
      worker.onmessageerror = fail
      worker.onmessage = ({ data }) => (data instanceof Blob ? resolve(data) : fail())
      worker.postMessage(job)
    })
  } finally {
    worker.terminate()
  }
}

export function TransferPanel() {
  const { exportBackup, exportCsv, prepareImport } = useDataTransfer()
  const fileInput = useRef<HTMLInputElement>(null)
  const [dialog, setDialog] = useState<Dialog | null>(null)
  const [busy, setBusy] = useState<'backup' | 'csv' | 'encrypt' | 'restore' | null>(null)
  const [status, setStatus] = useState('')
  const [last, setLast] = useState(lastExport)
  const [password, setPassword] = useState('')
  const [repeat, setRepeat] = useState('')
  const [error, setError] = useState('')
  function close() {
    setDialog(null)
    setPassword('')
    setRepeat('')
    setError('')
  }
  useEffect(() => {
    function hide() {
      if (document.hidden) close()
    }
    document.addEventListener('visibilitychange', hide)
    window.addEventListener('pagehide', close)
    return () => {
      document.removeEventListener('visibilitychange', hide)
      window.removeEventListener('pagehide', close)
    }
  }, [])
  async function run(kind: NonNullable<typeof busy>, action: () => Promise<void>) {
    if (busy) return
    setBusy(kind)
    setStatus('')
    close()
    try {
      await action()
    } catch (err) {
      setStatus(err instanceof Error ? err.message : 'Data transfer failed.')
    } finally {
      setBusy(null)
    }
  }
  function download(encrypted = false) {
    return run(encrypted ? 'encrypt' : 'backup', async () => {
      const result = await exportBackup(
        encrypted ? (data) => transform({ data, password }) : undefined,
      )
      const now = new Date().toISOString()
      setLast(now)
      try {
        localStorage.setItem(lastKey, now)
      } catch {
        /* optional display only */
      }
      setStatus(
        'Download requested. Check your downloads.' +
          (result.missingPhotos ? ' Missing photo files: ' + result.missingPhotos + '.' : ''),
      )
    })
  }
  function preview(file: File, encrypted = false) {
    return run('restore', async () => {
      if (file.size > MAX_BACKUP_BYTES + (encrypted ? 65536 : 0))
        throw new Error('Backup exceeds the 128 MiB limit.')
      const json = encrypted
        ? new File([await transform({ data: file, password })], 'backup.json', {
            type: 'application/json',
          })
        : file
      setDialog({ kind: 'merge', preview: await prepareImport(json) })
    })
  }
  function confirm() {
    if (!dialog) return
    if (dialog.kind === 'merge')
      return run('restore', async () => {
        const result = await dialog.preview.apply()
        setStatus(
          'Merged ' +
            result.rows +
            ' records and processed ' +
            result.photos +
            ' photo files. Skipped records: ' +
            result.skippedRows +
            '. Missing photo files: ' +
            result.missingPhotos +
            '.',
        )
      })
    if (!password || (dialog.kind === 'encrypt' && password.trim().length < 12))
      return setError(
        'Enter your password.' + (dialog.kind === 'encrypt' ? ' Use at least 12 characters.' : ''),
      )
    if (dialog.kind === 'unlock') return preview(dialog.file, true)
    if (password !== repeat) return setError('Passwords do not match.')
    return download(true)
  }
  const summary = dialog?.kind === 'merge' ? dialog.preview.summary : null
  const encrypt = dialog?.kind === 'encrypt'
  return (
    <>
      <Overline className="mb-3">Your data</Overline>
      <p className="mb-2 text-caption text-muted">
        Backups include gyms, machine settings, exercises, plans, workouts, notes and available
        photos. They exclude your profile, preferences, drafts and recovery phrase. JSON and CSV are
        readable by anyone with the file.
      </p>
      <div className="flex flex-col">
        <DataRow
          Icon={Lock}
          label="Encrypted backup"
          loading={busy === 'encrypt'}
          disabled={!!busy}
          onClick={() => setDialog({ kind: 'encrypt' })}
        />
        <DataRow
          Icon={Download}
          label="Back up now"
          loading={busy === 'backup'}
          disabled={!!busy}
          onClick={() => download()}
        />
        <DataRow
          Icon={Upload}
          label="Restore from backup"
          loading={busy === 'restore'}
          disabled={!!busy}
          onClick={() => fileInput.current?.click()}
        />
        <DataRow
          Icon={Copy}
          label="Export history (CSV)"
          loading={busy === 'csv'}
          disabled={!!busy}
          onClick={() =>
            run('csv', async () => {
              await exportCsv()
              setStatus('CSV download requested.')
            })
          }
          last
        />
      </div>
      <div role="status" className="mt-2 text-sm text-soft">
        {busy ? 'Processing on this device…' : status}
      </div>
      <p className="mt-2 text-caption text-muted">
        Last backup download requested on this device:{' '}
        {last ? new Date(last).toLocaleString() : 'none recorded'}. Back up now creates plain JSON.
        Restore accepts JSON or encrypted .bodycache files up to 128 MiB of data.
      </p>
      <input
        ref={fileInput}
        type="file"
        accept=".json,.bodycache,application/json"
        hidden
        onChange={(event) => {
          const file = event.target.files?.[0]
          event.target.value = ''
          if (!file) return
          if (file.name.toLowerCase().endsWith('.bodycache')) setDialog({ kind: 'unlock', file })
          else void preview(file)
        }}
      />
      <ConfirmSheet
        key={dialog?.kind}
        open={!!dialog}
        title={summary ? 'Merge this backup?' : encrypt ? 'Encrypt backup' : 'Unlock backup'}
        confirmLabel={
          summary ? 'Merge backup' : encrypt ? 'Encrypt and download' : 'Preview backup'
        }
        onConfirm={confirm}
        onClose={close}
        body={
          summary ? (
            <div>
              <p>
                {summary.newRows} new records · {summary.matchingRows} matching records ·{' '}
                {summary.photos} photo files
              </p>
              <p>
                Skipped records: {summary.skippedRows}. Missing photo files: {summary.missingPhotos}
                .
              </p>
              <p className="mt-3">
                Matching records may be overwritten. Other records stay. Back up your current data
                first.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {encrypt && (
                <p>
                  Use a unique password of at least 12 characters. Keep it safe. A recovery phrase
                  cannot unlock this file.
                </p>
              )}
              <input
                type="password"
                autoComplete={encrypt ? 'new-password' : 'off'}
                aria-label="Backup password"
                placeholder="Backup password"
                className="min-h-touch w-full rounded-control bg-inset px-3 text-base text-white"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
              {encrypt && (
                <input
                  type="password"
                  autoComplete="new-password"
                  aria-label="Repeat password"
                  placeholder="Repeat password"
                  className="min-h-touch w-full rounded-control bg-inset px-3 text-base text-white"
                  value={repeat}
                  onChange={(e) => setRepeat(e.target.value)}
                />
              )}
              {error && <p role="alert">{error}</p>}
            </div>
          )
        }
      />
    </>
  )
}
