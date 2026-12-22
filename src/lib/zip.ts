import { unzipSync, zipSync, type Zippable } from 'fflate'

const IMAGE_EXTENSIONS: Record<string, string> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  gif: 'image/gif',
  bmp: 'image/bmp',
  avif: 'image/avif',
  heic: 'image/heic',
  heif: 'image/heif',
  tif: 'image/tiff',
  tiff: 'image/tiff',
}

export function isZipFile(file: File): boolean {
  return (
    file.type === 'application/zip' ||
    file.type === 'application/x-zip-compressed' ||
    /\.zip$/i.test(file.name)
  )
}

export async function extractImagesFromZip(file: File): Promise<File[]> {
  const bytes = new Uint8Array(await file.arrayBuffer())
  const entries = unzipSync(bytes)
  const files: File[] = []

  for (const [entryPath, data] of Object.entries(entries)) {
    if (entryPath.endsWith('/')) continue
    const parts = entryPath.split('/')
    if (parts.includes('__MACOSX')) continue
    const baseName = parts[parts.length - 1]
    if (!baseName || baseName.startsWith('._') || baseName === '.DS_Store') continue

    const dot = baseName.lastIndexOf('.')
    if (dot === -1) continue
    const ext = baseName.slice(dot + 1).toLowerCase()
    const mime = IMAGE_EXTENSIONS[ext]
    if (!mime) continue

    files.push(new File([data as Uint8Array<ArrayBuffer>], baseName, { type: mime }))
  }

  return files
}

export async function createZip(files: { name: string; blob: Blob }[]): Promise<Blob> {
  const entries: Zippable = {}
  for (const { name, blob } of files) {
    // Images are already compressed, so just store them.
    entries[name] = [new Uint8Array(await blob.arrayBuffer()), { level: 0 }]
  }
  return new Blob([zipSync(entries) as Uint8Array<ArrayBuffer>], { type: 'application/zip' })
}
