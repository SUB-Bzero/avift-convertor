import { useEffect, useRef, useState } from 'react'

/** Accepts files dropped or pasted anywhere on the page. Returns whether a drag is in progress. */
export function useFileDrop(onFiles: (files: File[]) => void): boolean {
  const [dragging, setDragging] = useState(false)
  const callback = useRef(onFiles)

  useEffect(() => {
    callback.current = onFiles
  })

  useEffect(() => {
    // dragenter/dragleave fire for every child element, so count the nesting.
    let depth = 0
    const hasFiles = (event: DragEvent) => event.dataTransfer?.types.includes('Files') ?? false

    const listeners = {
      dragenter(event: DragEvent) {
        if (!hasFiles(event)) return
        event.preventDefault()
        depth++
        setDragging(true)
      },
      dragover(event: DragEvent) {
        if (!hasFiles(event)) return
        // Without this the browser opens the dropped file instead.
        event.preventDefault()
        event.dataTransfer!.dropEffect = 'copy'
      },
      dragleave(event: DragEvent) {
        if (!hasFiles(event)) return
        depth = Math.max(0, depth - 1)
        if (depth === 0) setDragging(false)
      },
      drop(event: DragEvent) {
        if (!hasFiles(event)) return
        event.preventDefault()
        depth = 0
        setDragging(false)
        const files = [...event.dataTransfer!.files]
        if (files.length > 0) callback.current(files)
      },
      paste(event: ClipboardEvent) {
        const files = [...(event.clipboardData?.files ?? [])]
        if (files.length === 0) return
        event.preventDefault()
        callback.current(files)
      },
    }

    const entries = Object.entries(listeners) as [string, EventListener][]
    for (const [type, listener] of entries) window.addEventListener(type, listener)
    return () => {
      for (const [type, listener] of entries) window.removeEventListener(type, listener)
    }
  }, [])

  return dragging
}
