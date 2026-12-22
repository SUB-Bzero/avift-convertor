import type { OutputFormat, SourceFormat } from './formats.ts'

export type OutputChoice = 'auto' | OutputFormat

/** libavif speed: lower is slower and compresses a little better. */
export type AvifSpeed = 4 | 6 | 8

export interface Settings {
  output: OutputChoice
  avifQuality: number
  avifSpeed: AvifSpeed
  lossless: boolean
  /** Keep full colour resolution (4:4:4) instead of 4:2:0. */
  fullColor: boolean
  jpegQuality: number
  webpQuality: number
  /** Fills transparent areas when the output is JPG. */
  background: string
}

export const DEFAULT_SETTINGS: Settings = {
  output: 'auto',
  avifQuality: 60,
  avifSpeed: 6,
  lossless: false,
  fullColor: false,
  jpegQuality: 90,
  webpQuality: 85,
  background: '#ffffff',
}

/** "Auto" turns AVIF into something widely supported, and everything else into AVIF. */
export function resolveOutput(
  choice: OutputChoice,
  source: SourceFormat,
  hasAlpha: boolean,
): OutputFormat {
  if (choice !== 'auto') return choice
  if (source !== 'avif') return 'avif'
  return hasAlpha ? 'png' : 'jpeg'
}

export function avifOptions(settings: Settings) {
  if (settings.lossless) return { lossless: true, speed: settings.avifSpeed }
  return {
    quality: settings.avifQuality,
    speed: settings.avifSpeed,
    subsample: settings.fullColor ? 3 : 1,
  }
}

/**
 * Describes the settings that affect one file's output, so a finished file is
 * only flagged as outdated when re-converting it would give a different result.
 */
export function outputKey(settings: Settings, source: SourceFormat, hasAlpha: boolean): string {
  const format = resolveOutput(settings.output, source, hasAlpha)
  switch (format) {
    case 'avif':
      return `avif ${JSON.stringify(avifOptions(settings))}`
    case 'jpeg':
      return `jpeg ${settings.jpegQuality} ${hasAlpha ? settings.background : ''}`
    case 'webp':
      return `webp ${settings.webpQuality}`
    case 'png':
      return 'png'
  }
}

export function sanitizeSettings(value: unknown): Settings {
  const input = (typeof value === 'object' && value !== null ? value : {}) as Record<string, unknown>
  const oneOf = <K extends keyof Settings>(key: K, allowed: readonly Settings[K][]): Settings[K] =>
    allowed.includes(input[key] as Settings[K]) ? (input[key] as Settings[K]) : DEFAULT_SETTINGS[key]
  const quality = (key: 'avifQuality' | 'jpegQuality' | 'webpQuality') => {
    const n = input[key]
    return typeof n === 'number' && Number.isFinite(n)
      ? Math.round(Math.min(100, Math.max(1, n)))
      : DEFAULT_SETTINGS[key]
  }

  return {
    output: oneOf('output', ['auto', 'avif', 'jpeg', 'png', 'webp']),
    avifQuality: quality('avifQuality'),
    avifSpeed: oneOf('avifSpeed', [4, 6, 8]),
    lossless: oneOf('lossless', [true, false]),
    fullColor: oneOf('fullColor', [true, false]),
    jpegQuality: quality('jpegQuality'),
    webpQuality: quality('webpQuality'),
    background:
      typeof input.background === 'string' && /^#[0-9a-f]{6}$/i.test(input.background)
        ? input.background
        : DEFAULT_SETTINGS.background,
  }
}

const STORAGE_KEY = 'avif-converter:settings'

export function loadSettings(): Settings {
  try {
    return sanitizeSettings(JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null'))
  } catch {
    return DEFAULT_SETTINGS
  }
}

export function saveSettings(settings: Settings): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings))
  } catch {
    // Storage can be blocked (private mode, embedded frames); settings just won't persist.
  }
}
