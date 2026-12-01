import { describe, expect, it } from 'vitest'
import {
  create_reading_minutes_tracker,
  estimate_reading_minutes,
  has_visible_text,
} from './reading-minutes'

function words(count: number) {
  return Array.from({ length: count }, () => 'slovo').join(' ')
}

describe('estimate_reading_minutes', () => {
  // The same cases as TestDefaultReadingMinutes in persefona-api, plus how tags split words.
  it.each([
    ['empty is minimum one', '', 1],
    ['tags only', '<h2></h2><b></b>', 1],
    ['200 words', words(200), 1],
    ['201 words rounds up', words(201), 2],
    ['400 words', `<ul><li>${words(400)}</li></ul>`, 2],
    ['401 words', `<p>${words(401)}</p>`, 3],
    ['tags separate words', `<h2>${words(100)}</h2><h3>${words(101)}</h3>`, 2],
    ['attributes are not words', `<a href="https://example.com/a b c d">${words(200)}</a>`, 1],
    ['nbsp separates words', 'a&nbsp;'.repeat(201), 2],
    ['numeric nbsp separates words', 'a&#160;'.repeat(201), 2],
    ['a stripped inline tag separates words', 'a<strong>b</strong>'.repeat(101), 2],
    ['line breaks separate words', 'a<br>'.repeat(201), 2],
    ['escaped markup is a word', '&lt;p&gt; '.repeat(201), 2],
  ])('%s', (_, html, minutes) => {
    expect(estimate_reading_minutes(html)).toBe(minutes)
  })
})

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

describe('create_reading_minutes_tracker', () => {
  describe('for a new article', () => {
    it('starts from the estimate of the empty body', () => {
      expect(create_reading_minutes_tracker(null).initial_minutes).toBe(1)
    })

    it('recomputes on every change of the body text', () => {
      const tracker = create_reading_minutes_tracker(null)

      expect(tracker.on_body_change(`<p>${words(201)}</p>`)).toBe(2)
      expect(tracker.on_body_change(`<p>${words(401)}</p>`)).toBe(3)
      expect(tracker.on_body_change(`<p>${words(3)}</p>`)).toBe(1)
    })

    it('leaves the field alone when only the formatting changes', () => {
      const tracker = create_reading_minutes_tracker(null)

      expect(tracker.on_body_change(`<p>${words(201)}</p>`)).toBe(2)
      expect(tracker.on_body_change(`<h2>${words(201)}</h2>`)).toBeNull()
      expect(tracker.on_body_change(`<p><strong>${words(201)}</strong></p>`)).toBeNull()
    })
  })

  describe('for an existing article', () => {
    // 7 minutes for a 3-word body can only be a manual value the API stored.
    const stored = { content_html: '<p>První <em>druhé</em> třetí</p>', reading_minutes: 7 }

    it('shows the stored number, not an estimate', () => {
      expect(create_reading_minutes_tracker(stored).initial_minutes).toBe(7)
    })

    it('keeps the stored number while the body text is unchanged', () => {
      const tracker = create_reading_minutes_tracker(stored)

      // The editor re-serializes the stored HTML; the text stays the same.
      expect(tracker.on_body_change('<p>První <em>druhé</em> třetí</p>')).toBeNull()
      expect(tracker.on_body_change('<h2>První <strong>druhé</strong> třetí</h2>')).toBeNull()
    })

    it('recomputes once the body text changes and again on every later change', () => {
      const tracker = create_reading_minutes_tracker(stored)

      expect(tracker.on_body_change('<p>První <em>druhé</em> třetí čtvrté</p>')).toBe(1)
      expect(tracker.on_body_change(`<p>${words(201)}</p>`)).toBe(2)
      expect(tracker.on_body_change(`<p>${words(201)}</p>`)).toBeNull()
      expect(tracker.on_body_change(`<p>${words(401)}</p>`)).toBe(3)
    })

    it('brings the stored number back when the original text is restored', () => {
      const tracker = create_reading_minutes_tracker(stored)

      expect(tracker.on_body_change('<p>První</p>')).toBe(1)
      expect(tracker.on_body_change('<p>První druhé třetí</p>')).toBe(7)
    })
  })
})
