import { describe, expect, it } from 'vitest'
import { canDecodePngExactly, detectFormat, isAnimated } from '../src/lib/formats.ts'

const bytes = (...parts: (string | number[])[]) =>
  new Uint8Array(
    parts.flatMap((part) =>
      typeof part === 'string' ? [...part].map((c) => c.charCodeAt(0)) : part,
    ),
  )

const u32 = (n: number) => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255]

const ftyp = (major: string, ...compatible: string[]) =>
  bytes(u32(16 + 4 * compatible.length), 'ftyp', major, u32(0), compatible.join(''))

const png = (...chunks: string[]) =>
  bytes(
    [0x89],
    'PNG\r\n\x1a\n',
    ...chunks.map((type) => [...u32(4), ...bytes(type), 0, 0, 0, 0, 0, 0, 0, 0]),
  )

function gif(frames: number) {
  const frame = [
    ...[0x21, 0xf9, 4, 0, 0, 0, 0, 0], // graphic control extension
    ...[0x2c, 0, 0, 0, 0, 1, 0, 1, 0, 0], // image descriptor
    ...[2, 2, 0x44, 0x01, 0], // LZW data
  ]
  return bytes(
    'GIF89a',
    [1, 0, 1, 0, 0x80, 0, 0], // screen descriptor with a 2-colour table
    [0, 0, 0, 255, 255, 255],
    [0x21, 0xff, 11],
    'NETSCAPE2.0',
    [3, 1, 0, 0, 0],
    ...Array.from({ length: frames }, () => frame),
    [0x3b],
  )
}

describe('detectFormat', () => {
  it.each([
    ['jpeg', bytes([0xff, 0xd8, 0xff, 0xe0])],
    ['png', png('IHDR')],
    ['gif', gif(1)],
    ['webp', bytes('RIFF', [0, 0, 0, 0], 'WEBPVP8 ')],
    ['bmp', bytes('BM', [0, 0, 0, 0])],
    ['tiff', bytes('II*\0', [8, 0, 0, 0])],
    ['avif', ftyp('avif', 'mif1', 'miaf')],
    ['avif', ftyp('mif1', 'avif', 'miaf')], // some encoders use a generic major brand
    ['avif', ftyp('avis', 'msf1')],
    ['heic', ftyp('heic', 'mif1')],
    ['unknown', ftyp('isom', 'mp41')],
    ['unknown', bytes('%PDF-1.7')],
    ['unknown', bytes()],
  ])('detects %s', (format, data) => {
    expect(detectFormat(data)).toBe(format)
  })
})

describe('isAnimated', () => {
  it('counts GIF frames', () => {
    expect(isAnimated(gif(1), 'gif')).toBe(false)
    expect(isAnimated(gif(3), 'gif')).toBe(true)
  })

  it('recognises APNG, animated WebP and AVIF sequences', () => {
    expect(isAnimated(png('IHDR', 'IDAT'), 'png')).toBe(false)
    expect(isAnimated(png('IHDR', 'acTL', 'IDAT'), 'png')).toBe(true)
    const webp = (flags: number) => bytes('RIFF', [0, 0, 0, 0], 'WEBPVP8X', u32(10), [flags])
    expect(isAnimated(webp(0x10), 'webp')).toBe(false)
    expect(isAnimated(webp(0x12), 'webp')).toBe(true)
    expect(isAnimated(ftyp('avif'), 'avif')).toBe(false)
    expect(isAnimated(ftyp('avis', 'avif'), 'avif')).toBe(true)
  })
})

describe('canDecodePngExactly', () => {
  it('rejects files whose colours or orientation the raw decoder would get wrong', () => {
    expect(canDecodePngExactly(png('IHDR', 'IDAT', 'IEND'))).toBe(true)
    expect(canDecodePngExactly(png('IHDR', 'sRGB', 'gAMA', 'IDAT'))).toBe(true)
    expect(canDecodePngExactly(png('IHDR', 'gAMA', 'IDAT'))).toBe(false)
    expect(canDecodePngExactly(png('IHDR', 'iCCP', 'IDAT'))).toBe(false)
    expect(canDecodePngExactly(png('IHDR', 'IDAT', 'eXIf'))).toBe(false)
  })
})
