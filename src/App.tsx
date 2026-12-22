import { useEffect, useMemo, useState } from 'react'
import { CompareDialog } from './components/CompareDialog.tsx'
import { DropZone } from './components/DropZone.tsx'
import { FileRow } from './components/FileRow.tsx'
import { SettingsPanel } from './components/SettingsPanel.tsx'
import { formatBytes, formatChange, replaceExtension, triggerDownload, uniqueName } from './lib/files.ts'
import { OUTPUT_FORMATS } from './lib/formats.ts'
import { loadSettings, outputKey, saveSettings } from './lib/settings.ts'
import { createZip } from './lib/zip.ts'
import { useConversionQueue, type DoneItem } from './useConversionQueue.ts'
import { useFileDrop } from './useFileDrop.ts'

export default function App() {
  const [settings, setSettings] = useState(loadSettings)
  const { items, addFiles, remove, clear, reconvert } = useConversionQueue(settings)
  const [compareId, setCompareId] = useState<string | null>(null)
  const dragging = useFileDrop(addFiles)

  useEffect(() => saveSettings(settings), [settings])

  // Unique across the whole list, so files in the ZIP never overwrite each other.
  const names = useMemo(() => {
    const taken = new Set<string>()
    return new Map(
      items.map((item) => {
        if (item.status !== 'done') return [item.id, item.file.name]
        const name = replaceExtension(item.file.name, OUTPUT_FORMATS[item.result.format].ext)
        return [item.id, uniqueName(name, taken)]
      }),
    )
  }, [items])

  const done = items.filter((item): item is DoneItem => item.status === 'done')
  const outdated = new Set(
    done
      .filter((item) => outputKey(settings, item.result.source, item.result.hasAlpha) !== item.key)
      .map((item) => item.id),
  )
  const before = done.reduce((sum, item) => sum + item.file.size, 0)
  const after = done.reduce((sum, item) => sum + item.result.blob.size, 0)
  const comparing = done.find((item) => item.id === compareId)

  const downloadAll = async () => {
    const zip = await createZip(
      done.map((item) => ({ name: names.get(item.id)!, blob: item.result.blob })),
    )
    const url = URL.createObjectURL(zip)
    triggerDownload(url, 'converted-images.zip')
    // Give the browser time to start the download before releasing the data.
    setTimeout(() => URL.revokeObjectURL(url), 60_000)
  }

  return (
    <main>
      <header className="masthead">
        <h1>AVIF Converter</h1>
        <p>
          Convert images to and from AVIF. Everything happens on your device — nothing is uploaded.
        </p>
      </header>

      <SettingsPanel settings={settings} onChange={setSettings} />
      <DropZone dragging={dragging} compact={items.length > 0} onFiles={addFiles} />

      {items.length > 0 && (
        <section aria-label="Files">
          <div className="toolbar">
            <p aria-live="polite">
              {done.length} of {items.length} converted
              {done.length > 0 && (
                <>
                  {' · '}
                  {formatBytes(before)} → <strong>{formatBytes(after)}</strong> (
                  {formatChange(before, after)})
                </>
              )}
            </p>
            <div>
              {outdated.size > 0 && (
                <button
                  type="button"
                  className="button primary"
                  onClick={() => reconvert(done.filter((item) => outdated.has(item.id)))}
                >
                  Apply new settings ({outdated.size})
                </button>
              )}
              {done.length > 1 && (
                <button type="button" className="button" onClick={downloadAll}>
                  Download all (.zip)
                </button>
              )}
              <button type="button" className="button" onClick={clear}>
                Clear
              </button>
            </div>
          </div>

          <ul className="files">
            {items.map((item) => (
              <FileRow
                key={item.id}
                item={item}
                outputName={names.get(item.id)!}
                outdated={outdated.has(item.id)}
                onCompare={() => setCompareId(item.id)}
                onRetry={() => reconvert([item])}
                onRemove={() => remove(item.id)}
              />
            ))}
          </ul>
        </section>
      )}

      {comparing && <CompareDialog item={comparing} onClose={() => setCompareId(null)} />}

      <footer className="colophon">
        Uses libavif compiled to WebAssembly. Converted files don't keep photo metadata such as
        camera details or GPS location.
      </footer>
    </main>
  )
}
