import { useState } from 'react'
import { formatBytes, formatChange } from '../lib/files.ts'
import { OUTPUT_FORMATS, SOURCE_LABELS } from '../lib/formats.ts'
import type { Item } from '../useConversionQueue.ts'

function Thumbnail({ src }: { src: string }) {
  const [broken, setBroken] = useState(false)
  if (broken) return <div className="thumb" aria-hidden="true" />
  return <img className="thumb" src={src} alt="" loading="lazy" onError={() => setBroken(true)} />
}

interface Props {
  item: Item
  outputName: string
  outdated: boolean
  onCompare: () => void
  onRetry: () => void
  onRemove: () => void
}

export function FileRow({ item, outputName, outdated, onCompare, onRetry, onRemove }: Props) {
  const done = item.status === 'done' ? item : null
  const src = done ? done.url : item.previewUrl

  return (
    <li className="panel file" data-status={item.status}>
      <Thumbnail key={src} src={src} />

      <div className="file-info">
        <div className="file-name" title={item.file.name}>
          {done ? outputName : item.file.name}
        </div>
        <div className="file-meta">
          {item.status === 'queued' && 'Waiting…'}
          {item.status === 'converting' && (
            <>
              <span className="spinner" aria-hidden="true" /> Converting…
            </>
          )}
          {item.status === 'error' && <span className="error">{item.message}</span>}
          {done &&
            [
              `${SOURCE_LABELS[done.result.source]} → ${OUTPUT_FORMATS[done.result.format].label}`,
              `${done.result.width}×${done.result.height}`,
              `${(done.result.durationMs / 1000).toFixed(1)} s`,
            ].join(' · ')}
        </div>
        {done?.result.animated && (
          <div className="note">Animated image: only the first frame was converted.</div>
        )}
        {outdated && <div className="note">Converted with your previous settings.</div>}
      </div>

      <div className="file-size">
        {done ? (
          <>
            <span>
              {formatBytes(item.file.size)} → <strong>{formatBytes(done.result.blob.size)}</strong>
            </span>
            <span className={done.result.blob.size > item.file.size ? 'change worse' : 'change'}>
              {formatChange(item.file.size, done.result.blob.size)}
            </span>
          </>
        ) : (
          <span>{formatBytes(item.file.size)}</span>
        )}
      </div>

      <div className="file-actions">
        {done && (
          <>
            <button type="button" className="button" onClick={onCompare}>
              Compare
            </button>
            <a className="button primary" href={done.url} download={outputName}>
              Download
            </a>
          </>
        )}
        {item.status === 'error' && (
          <button type="button" className="button" onClick={onRetry}>
            Retry
          </button>
        )}
        <button
          type="button"
          className="button icon"
          aria-label={`Remove ${item.file.name}`}
          title="Remove"
          onClick={onRemove}
        >
          ×
        </button>
      </div>
    </li>
  )
}
