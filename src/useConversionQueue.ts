import { useCallback, useEffect, useRef, useState } from 'react'
import { ConverterPool } from './lib/pool.ts'
import { outputKey, type Settings } from './lib/settings.ts'
import type { ConvertResult } from './lib/types.ts'
import { extractImagesFromZip, isZipFile } from './lib/zip.ts'

type ItemState =
  | { status: 'queued' | 'converting' }
  | { status: 'done'; result: ConvertResult; url: string; key: string }
  | { status: 'error'; message: string }

export type Item = { id: string; file: File; previewUrl: string } & ItemState
export type DoneItem = Extract<Item, { status: 'done' }>

function createPool(): ConverterPool {
  // Each encode can use a lot of memory, so don't run one per core.
  const size = Math.min(4, Math.floor((navigator.hardwareConcurrency || 2) / 2))
  return new ConverterPool(
    size,
    () => new Worker(new URL('./worker/convert.worker.ts', import.meta.url), { type: 'module' }),
  )
}

export function useConversionQueue(settings: Settings) {
  const [items, setItems] = useState<Item[]>([])
  const [pool] = useState(createPool)
  const urls = useRef(new Map<string, { preview: string; result?: string }>())
  // Bumped on every (re)submission so that late results from old jobs are ignored.
  const generations = useRef(new Map<string, number>())
  const nextId = useRef(0)

  useEffect(() => () => pool.cancelAll(), [pool])

  const update = useCallback((id: string, state: ItemState) => {
    setItems((current) =>
      current.map((item) =>
        item.id === id
          ? { id, file: item.file, previewUrl: item.previewUrl, ...state }
          : item,
      ),
    )
  }, [])

  const submit = useCallback(
    (id: string, file: File, settings: Settings) => {
      const generation = (generations.current.get(id) ?? 0) + 1
      generations.current.set(id, generation)
      const isCurrent = () => generations.current.get(id) === generation

      const itemUrls = urls.current.get(id)
      if (itemUrls?.result) URL.revokeObjectURL(itemUrls.result)
      update(id, { status: 'queued' })

      pool
        .convert(id, { file, settings }, () => update(id, { status: 'converting' }))
        .then((result) => {
          if (!isCurrent()) return
          const url = URL.createObjectURL(result.blob)
          urls.current.get(id)!.result = url
          const key = outputKey(settings, result.source, result.hasAlpha)
          update(id, { status: 'done', result, url, key })
        })
        .catch((error: Error) => {
          if (isCurrent()) update(id, { status: 'error', message: error.message })
        })
    },
    [pool, update],
  )

  const enqueueImages = useCallback(
    (files: File[]) => {
      const added = files.map((file) => {
        const id = String(nextId.current++)
        const previewUrl = URL.createObjectURL(file)
        urls.current.set(id, { preview: previewUrl })
        return { id, file, previewUrl, status: 'queued' as const }
      })
      setItems((current) => [...current, ...added])
      for (const { id, file } of added) submit(id, file, settings)
    },
    [settings, submit],
  )

  const addErrorItem = useCallback((file: File, message: string) => {
    const id = String(nextId.current++)
    setItems((current) => [...current, { id, file, previewUrl: '', status: 'error', message }])
  }, [])

  const addFiles = useCallback(
    (files: File[]) => {
      const images: File[] = []
      const zips: File[] = []
      for (const file of files) {
        if (isZipFile(file)) zips.push(file)
        else images.push(file)
      }
      if (images.length > 0) enqueueImages(images)
      for (const zip of zips) {
        extractImagesFromZip(zip)
          .then((extracted) => {
            if (extracted.length === 0) {
              addErrorItem(zip, 'No supported images found in this ZIP file.')
            } else {
              enqueueImages(extracted)
            }
          })
          .catch(() => {
            addErrorItem(zip, "Couldn't read this ZIP file. It may be damaged or encrypted.")
          })
      }
    },
    [enqueueImages, addErrorItem],
  )

  const release = (id: string) => {
    generations.current.delete(id)
    const itemUrls = urls.current.get(id)
    if (!itemUrls) return
    URL.revokeObjectURL(itemUrls.preview)
    if (itemUrls.result) URL.revokeObjectURL(itemUrls.result)
    urls.current.delete(id)
  }

  const remove = (id: string) => {
    release(id)
    pool.cancel(id)
    setItems((current) => current.filter((item) => item.id !== id))
  }

  const clear = () => {
    for (const id of [...urls.current.keys()]) release(id)
    pool.cancelAll()
    setItems([])
  }

  const reconvert = (targets: Item[]) => {
    for (const { id, file } of targets) submit(id, file, settings)
  }

  return { items, addFiles, remove, clear, reconvert }
}
