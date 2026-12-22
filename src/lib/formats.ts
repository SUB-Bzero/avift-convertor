export type SourceFormat =
  | 'avif'
  | 'jpeg'
  | 'png'
  | 'webp'
  | 'gif'
  | 'bmp'
  | 'tiff'
  | 'heic'
  | 'unknown'

export type OutputFormat = 'avif' | 'jpeg' | 'png' | 'webp'

export const OUTPUT_FORMATS: Record<OutputFormat, { label: string; mime: string; ext: string }> = {
  avif: { label: 'AVIF', mime: 'image/avif', ext: 'avif' },
  jpeg: { label: 'JPG', mime: 'image/jpeg', ext: 'jpg' },
  png: { label: 'PNG', mime: 'image/png', ext: 'png' },
  webp: { label: 'WebP', mime: 'image/webp', ext: 'webp' },
}

export const SOURCE_LABELS: Record<SourceFormat, string> = {
  avif: 'AVIF',
  jpeg: 'JPG',
  png: 'PNG',
  webp: 'WebP',
  gif: 'GIF',
  bmp: 'BMP',
  tiff: 'TIFF',
  heic: 'HEIC',
  unknown: 'Image',
}

function ascii(bytes: Uint8Array, start: number, length: number): string {
  return String.fromCharCode(...bytes.subarray(start, start + length))
}

function uint32(bytes: Uint8Array, offset: number): number {
  return new DataView(bytes.buffer, bytes.byteOffset + offset, 4).getUint32(0)
}

/** Brands listed in the `ftyp` box that starts AVIF and HEIC files. */
function ftypBrands(bytes: Uint8Array): string[] {
  if (bytes.length < 12 || ascii(bytes, 4, 4) !== 'ftyp') return []
  const end = Math.min(uint32(bytes, 0), bytes.length)
  const brands = [ascii(bytes, 8, 4)]
  for (let offset = 16; offset + 4 <= end; offset += 4) brands.push(ascii(bytes, offset, 4))
  return brands
}

/** Identifies a file by its contents, not its extension. */
export function detectFormat(bytes: Uint8Array): SourceFormat {
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'jpeg'
  if (bytes[0] === 0x89 && ascii(bytes, 1, 3) === 'PNG') return 'png'
  const gif = ascii(bytes, 0, 6)
  if (gif === 'GIF87a' || gif === 'GIF89a') return 'gif'
  if (ascii(bytes, 0, 4) === 'RIFF' && ascii(bytes, 8, 4) === 'WEBP') return 'webp'
  if (ascii(bytes, 0, 2) === 'BM') return 'bmp'
  if (ascii(bytes, 0, 4) === 'II*\0' || ascii(bytes, 0, 4) === 'MM\0*') return 'tiff'

  const brands = ftypBrands(bytes)
  if (brands.includes('avif') || brands.includes('avis')) return 'avif'
  const heicBrands = ['heic', 'heix', 'hevc', 'heim', 'heis', 'mif1', 'msf1']
  if (brands.some((brand) => heicBrands.includes(brand))) return 'heic'
  return 'unknown'
}

export function pngChunkTypes(bytes: Uint8Array): Set<string> {
  const types = new Set<string>()
  // 8-byte signature, then chunks of: length, type, data, CRC.
  for (let offset = 8; offset + 8 <= bytes.length; offset += 12 + uint32(bytes, offset)) {
    types.add(ascii(bytes, offset + 4, 4))
  }
  return types
}

/**
 * The raw PNG decoder ignores colour profiles and EXIF orientation, so it is
 * only safe for files that have neither.
 */
export function canDecodePngExactly(bytes: Uint8Array): boolean {
  const chunks = pngChunkTypes(bytes)
  if (chunks.has('iCCP') || chunks.has('cICP') || chunks.has('eXIf')) return false
  if ((chunks.has('gAMA') || chunks.has('cHRM')) && !chunks.has('sRGB')) return false
  return true
}

function isAnimatedGif(bytes: Uint8Array): boolean {
  const colorTableSize = (flags: number) => (flags & 0x80 ? 3 * (2 << (flags & 0x07)) : 0)
  const skipSubBlocks = (offset: number) => {
    while (offset < bytes.length && bytes[offset] !== 0) offset += bytes[offset] + 1
    return offset + 1
  }

  let frames = 0
  let offset = 13 + colorTableSize(bytes[10])
  while (offset < bytes.length) {
    const block = bytes[offset]
    if (block === 0x21) {
      // Extension: introducer, label, sub-blocks.
      offset = skipSubBlocks(offset + 2)
    } else if (block === 0x2c) {
      // Image: 10-byte descriptor, optional colour table, LZW code size, sub-blocks.
      if (++frames > 1) return true
      offset = skipSubBlocks(offset + 11 + colorTableSize(bytes[offset + 9]))
    } else {
      break
    }
  }
  return false
}

export function isAnimated(bytes: Uint8Array, format: SourceFormat): boolean {
  switch (format) {
    case 'gif':
      return isAnimatedGif(bytes)
    case 'png':
      return pngChunkTypes(bytes).has('acTL')
    case 'webp':
      return ascii(bytes, 12, 4) === 'VP8X' && (bytes[20] & 0x02) !== 0
    case 'avif':
      return ftypBrands(bytes).includes('avis')
    default:
      return false
  }
}
