import { describe, expect, it } from 'vitest'
import { has_visible_text } from './reading-minutes'

describe('has_visible_text', () => {
  it('ignores markup and whitespace without text', () => {
    expect(has_visible_text('<strong> </strong><h2>&nbsp;</h2>')).toBe(false)
    expect(has_visible_text('<p></p>')).toBe(false)
    expect(has_visible_text('')).toBe(false)
  })

  it('finds text', () => {
    expect(has_visible_text('<strong>x</strong>')).toBe(true)
  })
})
