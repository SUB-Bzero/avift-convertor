import { useRef } from 'react'

interface Props {
  dragging: boolean
  compact: boolean
  onFiles: (files: File[]) => void
}

export function DropZone({ dragging, compact, onFiles }: Props) {
  const input = useRef<HTMLInputElement>(null)

  return (
    <>
      <button
        type="button"
        className={`dropzone${compact ? ' compact' : ''}${dragging ? ' dragging' : ''}`}
        onClick={() => input.current?.click()}
      >
        <svg width="40" height="40" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path
            d="M12 15V4m0 0L8 8m4-4 4 4M5 15v3a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-3"
            stroke="currentColor"
            strokeWidth="1.7"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
        <strong>{dragging ? 'Drop to convert' : compact ? 'Add more images' : 'Drop images here'}</strong>
        <span>or click to choose · you can also paste</span>
        {!compact && <small>JPG, PNG, WebP, GIF, BMP, AVIF or .zip folder</small>}
      </button>
      <input
        ref={input}
        type="file"
        accept="image/*,.avif,.heic,.heif,.zip,application/zip"
        multiple
        hidden
        onChange={(event) => {
          onFiles([...(event.target.files ?? [])])
          // Allow choosing the same file again.
          event.target.value = ''
        }}
      />
    </>
  )
}
