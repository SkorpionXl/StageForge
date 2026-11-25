import { afterEach, describe, expect, it } from 'vitest'
import { detectLanguage, dictionaries, formatNumber, setLanguage, t } from '../src/core/i18n'

const placeholders = (s: string): string[] => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort()

afterEach(() => setLanguage('en'))

describe('i18n', () => {
  it('German and English have the same keys and the same placeholders', () => {
    const en = dictionaries.en
    const de = dictionaries.de
    expect(Object.keys(de).sort()).toEqual(Object.keys(en).sort())
    for (const key of Object.keys(en) as (keyof typeof en)[]) {
      expect(placeholders(de[key]), key).toEqual(placeholders(en[key]))
      expect(de[key].trim(), key).not.toBe('')
    }
  })

  it('fills placeholders', () => {
    setLanguage('de')
    expect(t('status.attached', { id: 'F34200', target: 'F34100' })).toBe('F34200 an F34100 angesetzt')
  })

  it('detects the language and formats numbers', () => {
    expect(detectLanguage('de-DE')).toBe('de')
    expect(detectLanguage('en-US')).toBe('en')
    expect(detectLanguage('fr')).toBe('en')
    setLanguage('de')
    expect(formatNumber(12.5)).toBe('12,5')
    setLanguage('en')
    expect(formatNumber(12.5)).toBe('12.5')
  })
})
