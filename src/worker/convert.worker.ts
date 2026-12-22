import { detectFormat, isAnimated } from '../lib/formats.ts'
import { resolveOutput } from '../lib/settings.ts'
import type { ConvertRequest, ConvertResponse, ConvertResult } from '../lib/types.ts'
import { decodeImage, encodeImage, hasTransparency } from './codecs.ts'

async function convert({ file, settings }: ConvertRequest): Promise<ConvertResult> {
  const startedAt = performance.now()
  const bytes = new Uint8Array(await file.arrayBuffer())
  const source = detectFormat(bytes)
  const animated = isAnimated(bytes, source)

  // "lossless" only affects AVIF output, which is what non-AVIF sources get by default.
  const lossless =
    settings.lossless && resolveOutput(settings.output, source, false) === 'avif'
  const image = await decodeImage(file, bytes, source, lossless)
  const { width, height } = image
  const hasAlpha = hasTransparency(image)

  const format = resolveOutput(settings.output, source, hasAlpha)
  const blob = await encodeImage(image, format, settings)

  return {
    blob,
    source,
    format,
    width,
    height,
    hasAlpha,
    animated,
    durationMs: performance.now() - startedAt,
  }
}

function describeError(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error)
  if (/memory|allocation|OOM|Encoding error/i.test(message)) {
    return 'Ran out of memory. This image is too large to convert in the browser.'
  }
  return message
}

self.onmessage = async ({ data }: MessageEvent<ConvertRequest>) => {
  let response: ConvertResponse
  try {
    response = { ok: true, result: await convert(data) }
  } catch (error) {
    console.error(error)
    response = { ok: false, error: describeError(error) }
  }
  self.postMessage(response)
}
