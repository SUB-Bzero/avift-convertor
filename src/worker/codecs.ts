import { canDecodePngExactly, type OutputFormat, type SourceFormat } from '../lib/formats.ts'
import { avifOptions, type Settings } from '../lib/settings.ts'

/**
 * Decodes to 8-bit RGBA. The browser's decoder is used because it applies EXIF
 * orientation and converts wide-gamut colour profiles to sRGB.
 *
 * Canvas pixels are stored premultiplied, which slightly alters semi-transparent
 * colours, so lossless PNG conversion bypasses it where possible.
 */
export async function decodeImage(
  file: Blob,
  bytes: Uint8Array<ArrayBuffer>,
  source: SourceFormat,
  lossless: boolean,
): Promise<ImageData> {
  if (lossless && source === 'png' && canDecodePngExactly(bytes)) {
    const { default: decodePng } = await import('@jsquash/png/decode')
    return decodePng(bytes.buffer)
  }

  let bitmap: ImageBitmap
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' })
  } catch {
    if (source === 'avif') {
      // Older browsers without native AVIF support.
      const { default: decodeAvif } = await import('@jsquash/avif/decode')
      const image = await decodeAvif(bytes.buffer)
      if (image) return image
    }
    throw new Error(
      source === 'heic' || source === 'tiff'
        ? `This browser can't open ${source.toUpperCase()} files. Try Safari, or export it as JPG first.`
        : "Couldn't read this file. It may be damaged, or not an image.",
    )
  }

  try {
    const context = new OffscreenCanvas(bitmap.width, bitmap.height).getContext('2d', {
      willReadFrequently: true,
    })
    if (!context) throw new Error('This image is too large to convert in the browser.')
    context.drawImage(bitmap, 0, 0)
    return context.getImageData(0, 0, bitmap.width, bitmap.height)
  } finally {
    bitmap.close()
  }
}

export function hasTransparency({ data }: ImageData): boolean {
  for (let i = 3; i < data.length; i += 4) {
    if (data[i] !== 255) return true
  }
  return false
}

/** Composites onto a solid colour, in place. JPG has no transparency. */
function flatten(image: ImageData, background: string): ImageData {
  const color = [1, 3, 5].map((i) => parseInt(background.slice(i, i + 2), 16))
  const { data } = image
  for (let i = 0; i < data.length; i += 4) {
    const alpha = data[i + 3] / 255
    if (alpha === 1) continue
    for (let c = 0; c < 3; c++) data[i + c] = data[i + c] * alpha + color[c] * (1 - alpha)
    data[i + 3] = 255
  }
  return image
}

function encodeWithCanvas(image: ImageData, type: string, quality?: number): Promise<Blob> {
  const canvas = new OffscreenCanvas(image.width, image.height)
  const context = canvas.getContext('2d')
  if (!context) throw new Error('This image is too large to convert in the browser.')
  context.putImageData(image, 0, 0)
  return canvas.convertToBlob({ type, quality: quality && quality / 100 })
}

/** May modify `image`. */
export async function encodeImage(
  image: ImageData,
  format: OutputFormat,
  settings: Settings,
): Promise<Blob> {
  switch (format) {
    case 'avif': {
      const { default: encodeAvif } = await import('@jsquash/avif/encode')
      const buffer = await encodeAvif(image, avifOptions(settings))
      return new Blob([buffer], { type: 'image/avif' })
    }
    case 'jpeg':
      return encodeWithCanvas(
        flatten(image, settings.background),
        'image/jpeg',
        settings.jpegQuality,
      )
    case 'png':
      return encodeWithCanvas(image, 'image/png')
    case 'webp': {
      const blob = await encodeWithCanvas(image, 'image/webp', settings.webpQuality)
      if (blob.type === 'image/webp') return blob
      // Some browsers (Safari) can't encode WebP and silently return PNG.
      const { default: encodeWebp } = await import('@jsquash/webp/encode')
      const buffer = await encodeWebp(image, { quality: settings.webpQuality })
      return new Blob([buffer], { type: 'image/webp' })
    }
  }
}
