import { zipSync, type Zippable } from 'fflate'

export async function createZip(files: { name: string; blob: Blob }[]): Promise<Blob> {
  const entries: Zippable = {}
  for (const { name, blob } of files) {
    // Images are already compressed, so just store them.
    entries[name] = [new Uint8Array(await blob.arrayBuffer()), { level: 0 }]
  }
  return new Blob([zipSync(entries) as Uint8Array<ArrayBuffer>], { type: 'application/zip' })
}
