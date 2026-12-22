import { zipSync } from 'fflate'
import { describe, expect, it } from 'vitest'
import { extractImagesFromZip, isZipFile } from '../src/lib/zip.ts'

describe('isZipFile', () => {
  it('matches .zip extension and zip MIME types', () => {
    expect(isZipFile(new File([], 'photos.zip'))).toBe(true)
    expect(isZipFile(new File([], 'ARCHIVE.ZIP'))).toBe(true)
    expect(isZipFile(new File([], 'archive', { type: 'application/zip' }))).toBe(true)
    expect(isZipFile(new File([], 'archive', { type: 'application/x-zip-compressed' }))).toBe(true)
    expect(isZipFile(new File([], 'photo.png', { type: 'image/png' }))).toBe(false)
  })
})

describe('extractImagesFromZip', () => {
  it('extracts supported images from nested folders and skips metadata/non-images', async () => {
    const bytes = zipSync({
      'folder/a.png': new Uint8Array([1, 2, 3]),
      'folder/sub/b.JPG': new Uint8Array([4, 5]),
      'folder/c.avif': new Uint8Array([6]),
      'folder/readme.txt': new Uint8Array([7]),
      'folder/.DS_Store': new Uint8Array([8]),
      'folder/._a.png': new Uint8Array([9]),
      '__MACOSX/folder/a.png': new Uint8Array([10]),
      'folder/empty/': new Uint8Array(0),
    })
    const zipFile = new File([bytes], 'batch.zip', { type: 'application/zip' })

    const extracted = await extractImagesFromZip(zipFile)
    expect(extracted.map((f) => [f.name, f.type])).toEqual([
      ['a.png', 'image/png'],
      ['b.JPG', 'image/jpeg'],
      ['c.avif', 'image/avif'],
    ])
    expect(new Uint8Array(await extracted[0].arrayBuffer())).toEqual(new Uint8Array([1, 2, 3]))
  })

  it('rejects on corrupted zip data', async () => {
    const bad = new File([new Uint8Array([0, 1, 2, 3])], 'broken.zip', { type: 'application/zip' })
    await expect(extractImagesFromZip(bad)).rejects.toThrow()
  })
})
