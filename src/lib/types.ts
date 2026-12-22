import type { OutputFormat, SourceFormat } from './formats.ts'
import type { Settings } from './settings.ts'

export interface ConvertRequest {
  file: Blob
  settings: Settings
}

export interface ConvertResult {
  blob: Blob
  source: SourceFormat
  format: OutputFormat
  width: number
  height: number
  hasAlpha: boolean
  /** Only the first frame of an animation is converted. */
  animated: boolean
  durationMs: number
}

export type ConvertResponse = { ok: true; result: ConvertResult } | { ok: false; error: string }
