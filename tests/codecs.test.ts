// Runs the real WebAssembly codecs, so it checks what users actually get.
import { readFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import initAvifDecoder, { init as loadAvifDecoder } from '@jsquash/avif/decode'
import { init as loadAvifEncoder } from '@jsquash/avif/encode'
import { init as loadPngDecoder } from '@jsquash/png/decode'
import encodePng, { init as loadPngEncoder } from '@jsquash/png/encode'
import { beforeAll, describe, expect, it } from 'vitest'
import { detectFormat } from '../src/lib/formats.ts'
import { DEFAULT_SETTINGS } from '../src/lib/settings.ts'
import { decodeImage, encodeImage, hasTransparency } from '../src/worker/codecs.ts'

const require = createRequire(import.meta.url)
const wasm = async (path: string) => WebAssembly.compile(await readFile(require.resolve(path)))

// Node has no ImageData; the codecs only need this shape.
globalThis.ImageData ??= class {
  data: Uint8ClampedArray
  width: number
  height: number
  constructor(data: Uint8ClampedArray, width: number, height: number) {
    this.data = data
    this.width = width
    this.height = height
  }
} as unknown as typeof ImageData

/** A gradient with a full range of alpha values, including fully transparent. */
function sample(width = 64, height = 48, opaque = false): ImageData {
  const data = new Uint8ClampedArray(width * height * 4)
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      data.set([x * 4, y * 5, (x * y) % 256, opaque ? 255 : (x * 4 + y) % 256], (y * width + x) * 4)
    }
  }
  return new ImageData(data, width, height)
}

beforeAll(async () => {
  await loadAvifEncoder(await wasm('@jsquash/avif/codec/enc/avif_enc.wasm'))
  await loadAvifDecoder(await wasm('@jsquash/avif/codec/dec/avif_dec.wasm'))
  await loadPngEncoder(await wasm('@jsquash/png/codec/pkg/squoosh_png_bg.wasm'))
  await loadPngDecoder(await wasm('@jsquash/png/codec/pkg/squoosh_png_bg.wasm'))
})

async function decodeAvif(blob: Blob) {
  return (await initAvifDecoder(await blob.arrayBuffer()))!
}

describe('AVIF encoding', () => {
  it('is pixel-exact when lossless, including semi-transparent pixels', async () => {
    const image = sample()
    const blob = await encodeImage(image, 'avif', { ...DEFAULT_SETTINGS, lossless: true })
    expect(blob.type).toBe('image/avif')
    expect(detectFormat(new Uint8Array(await blob.arrayBuffer()))).toBe('avif')
    const decoded = await decodeAvif(blob)
    expect([decoded.width, decoded.height]).toEqual([64, 48])
    expect(Buffer.from(decoded.data).equals(Buffer.from(sample().data))).toBe(true)
  })

  it('produces smaller files at lower quality and keeps transparency', async () => {
    const encode = (avifQuality: number) =>
      encodeImage(sample(), 'avif', { ...DEFAULT_SETTINGS, avifQuality })
    const [low, high] = await Promise.all([encode(20), encode(95)])
    expect(low.size).toBeLessThan(high.size)
    expect(hasTransparency(await decodeAvif(high))).toBe(true)
  })

  it('stays opaque for opaque input', async () => {
    const blob = await encodeImage(sample(64, 48, true), 'avif', DEFAULT_SETTINGS)
    expect(hasTransparency(await decodeAvif(blob))).toBe(false)
  })
})

describe('PNG input', () => {
  it('bypasses the canvas for lossless conversion, so pixels are untouched', async () => {
    const png = new Uint8Array(await encodePng(sample()))
    const image = await decodeImage(new Blob([png]), png, 'png', true)
    expect(Buffer.from(image.data).equals(Buffer.from(sample().data))).toBe(true)
  })
})
