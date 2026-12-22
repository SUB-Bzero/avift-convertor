import { useEffect, useRef, useState, type CSSProperties, type PointerEvent } from 'react'
import { formatBytes } from '../lib/files.ts'
import { OUTPUT_FORMATS, SOURCE_LABELS } from '../lib/formats.ts'
import type { DoneItem } from '../useConversionQueue.ts'

interface Props {
  item: DoneItem
  onClose: () => void
}

/** Before/after view: the original on the left of the divider, the result on the right. */
export function CompareDialog({ item, onClose }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [position, setPosition] = useState(50)
  const [actualSize, setActualSize] = useState(false)
  const [originalBroken, setOriginalBroken] = useState(false)
  const { result, url, previewUrl, file } = item

  useEffect(() => {
    if (!dialog.current?.open) dialog.current?.showModal()
  }, [])

  const drag = (event: PointerEvent<HTMLDivElement>) => {
    // At 100% the drag gesture is needed for scrolling; use the slider instead.
    if (actualSize || !(event.buttons & 1)) return
    const bounds = event.currentTarget.getBoundingClientRect()
    const percent = ((event.clientX - bounds.left) / bounds.width) * 100
    setPosition(Math.min(100, Math.max(0, percent)))
  }

  return (
    <dialog
      ref={dialog}
      className="compare"
      aria-label={`Compare ${file.name}`}
      onClose={onClose}
      onClick={(event) => event.target === event.currentTarget && dialog.current?.close()}
    >
      <div className="compare-body">
        <header>
          <span>
            <strong>Original</strong> {SOURCE_LABELS[result.source]} · {formatBytes(file.size)}
          </span>
          <span>
            <strong>Converted</strong> {OUTPUT_FORMATS[result.format].label} ·{' '}
            {formatBytes(result.blob.size)}
          </span>
        </header>

        {originalBroken && <p className="note">This browser can't display the original file.</p>}

        <div className={actualSize ? 'viewport actual' : 'viewport'}>
          <div
            className="stage"
            style={
              {
                '--width': `${result.width}px`,
                '--ratio': result.width / result.height,
              } as CSSProperties
            }
            onPointerDown={(event) => {
              if (!actualSize) event.currentTarget.setPointerCapture(event.pointerId)
              drag(event)
            }}
            onPointerMove={drag}
          >
            <img
              src={url}
              alt="Converted"
              draggable={false}
              style={{ clipPath: `inset(0 0 0 ${position}%)` }}
            />
            <img
              src={previewUrl}
              alt="Original"
              draggable={false}
              onError={() => setOriginalBroken(true)}
              style={{ clipPath: `inset(0 ${100 - position}% 0 0)` }}
            />
            <div className="divider" style={{ left: `${position}%` }} />
          </div>
        </div>

        <footer>
          <input
            type="range"
            min={0}
            max={100}
            value={position}
            aria-label="Divider position"
            onChange={(event) => setPosition(Number(event.target.value))}
          />
          <button type="button" className="button" onClick={() => setActualSize((value) => !value)}>
            {actualSize ? 'Fit to screen' : 'View at 100%'}
          </button>
          <button type="button" className="button" onClick={() => dialog.current?.close()}>
            Close
          </button>
        </footer>
      </div>
    </dialog>
  )
}
