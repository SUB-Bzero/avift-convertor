import { describe, expect, it } from 'vitest'
import { formatBytes, formatChange, replaceExtension, uniqueName } from '../src/lib/files.ts'
import {
  DEFAULT_SETTINGS,
  outputKey,
  resolveOutput,
  sanitizeSettings,
} from '../src/lib/settings.ts'

describe('resolveOutput', () => {
  it('picks a sensible format in auto mode', () => {
    expect(resolveOutput('auto', 'jpeg', false)).toBe('avif')
    expect(resolveOutput('auto', 'png', true)).toBe('avif')
    expect(resolveOutput('auto', 'avif', false)).toBe('jpeg')
    expect(resolveOutput('auto', 'avif', true)).toBe('png')
  })

  it('respects an explicit choice', () => {
    expect(resolveOutput('webp', 'avif', true)).toBe('webp')
  })
})

describe('outputKey', () => {
  const key = (patch: object, source: 'jpeg' | 'avif' = 'jpeg') =>
    outputKey({ ...DEFAULT_SETTINGS, ...patch }, source, false)

  it('changes only for settings that affect the file', () => {
    expect(key({ avifQuality: 80 })).not.toBe(key({}))
    expect(key({ jpegQuality: 50 })).toBe(key({}))
    expect(key({ avifQuality: 80 }, 'avif')).toBe(key({}, 'avif'))
    expect(key({ jpegQuality: 50 }, 'avif')).not.toBe(key({}, 'avif'))
    expect(key({ output: 'avif' })).toBe(key({}))
  })

  it('ignores quality when lossless', () => {
    expect(key({ lossless: true, avifQuality: 10 })).toBe(key({ lossless: true, avifQuality: 90 }))
  })
})

describe('sanitizeSettings', () => {
  it('falls back to defaults for missing or invalid values', () => {
    expect(sanitizeSettings(null)).toEqual(DEFAULT_SETTINGS)
    expect(
      sanitizeSettings({
        output: 'gif',
        avifQuality: 'high',
        jpegQuality: 500,
        avifSpeed: 2,
        background: 'red',
        lossless: true,
      }),
    ).toEqual({ ...DEFAULT_SETTINGS, jpegQuality: 100, lossless: true })
  })
})

describe('file names and sizes', () => {
  it('replaces only the last extension', () => {
    expect(replaceExtension('holiday.photo.JPG', 'avif')).toBe('holiday.photo.avif')
    expect(replaceExtension('screenshot', 'png')).toBe('screenshot.png')
    expect(replaceExtension('.hidden', 'avif')).toBe('.hidden.avif')
  })

  it('keeps names unique, ignoring case', () => {
    const taken = new Set<string>()
    expect(uniqueName('a.avif', taken)).toBe('a.avif')
    expect(uniqueName('A.avif', taken)).toBe('A (2).avif')
    expect(uniqueName('a.avif', taken)).toBe('a (3).avif')
  })

  it('formats sizes and changes', () => {
    expect(formatBytes(512)).toBe('512 B')
    expect(formatBytes(1536)).toBe('1.5 KB')
    expect(formatBytes(204_800)).toBe('200 KB')
    expect(formatBytes(1_048_575)).toBe('1.0 MB')
    expect(formatChange(1000, 180)).toBe('−82%')
    expect(formatChange(100, 150)).toBe('+50%')
    expect(formatChange(100, 100)).toBe('±0%')
  })
})
