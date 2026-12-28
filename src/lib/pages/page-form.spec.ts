import { describe, expect, it } from 'vitest'
import {
  get_document_confirmation,
  get_document_delete_block,
  validate_document_form,
} from './document-form'
import {
  SYSTEM_PAGE_NOTES,
  get_page_confirmation,
  get_page_path,
  get_page_delete_block,
  has_subheading_without_heading,
  is_page_form_dirty,
  to_page_request,
  validate_page_form,
  type PageFormData,
} from './page-form'
import { PAGE_MARKER_MESSAGE } from './page-messages'

const FORM: PageFormData = {
  title: 'Stížnosti',
  lead: 'Jak podat stížnost.',
  content_html: '<h2>Kdo</h2><p>Text</p>',
  effective_on: '2027-01-01',
}
const EMPTY: PageFormData = { title: 'Název', lead: '', content_html: '<p></p>', effective_on: '' }

describe('page form', () => {
  it('sends trimmed texts, no text for an empty editor and null for no date', () => {
    expect(to_page_request({ ...EMPTY, title: '  Název ' })).toEqual({
      title: 'Název',
      lead: '',
      content_html: '',
      effective_on: null,
    })
  })

  it('does not count spaces around a text or an empty paragraph as a change', () => {
    expect(is_page_form_dirty({ ...EMPTY, title: 'Název ' }, { ...EMPTY, content_html: '' })).toBe(
      false
    )
    expect(is_page_form_dirty({ ...FORM, effective_on: '' }, FORM)).toBe(true)
  })

  it('saves a draft with a title only, but a published page only complete', () => {
    expect(validate_page_form(EMPTY, false)).toEqual({})
    expect(Object.keys(validate_page_form(EMPTY, true)).sort()).toEqual(['content_html', 'lead'])
    expect(validate_page_form({ ...EMPTY, title: ' ' }, false).title).toBe('Vyplňte název.')
  })

  it('checks the limits in characters', () => {
    expect(validate_page_form({ ...FORM, title: 'ž'.repeat(120) }, true)).toEqual({})
    expect(validate_page_form({ ...FORM, title: 'ž'.repeat(121) }, true).title).toContain('120')
    expect(validate_page_form({ ...FORM, lead: 'x'.repeat(301) }, false).lead).toContain('300')
    expect(
      validate_page_form({ ...FORM, content_html: 'x'.repeat(100_001) }, false).content_html
    ).toContain('příliš dlouhý')
    expect(validate_page_form({ ...FORM, effective_on: '1989-12-31' }, false).effective_on).toBe(
      'Datum musí být mezi lety 1990 a 2100.'
    )
  })

  it('keeps a working text out of a published page, also when it is split by formatting', () => {
    const working = { ...FORM, content_html: '<p><strong>[PRACOVNÍ</strong> TEXT] a</p>' }
    expect(validate_page_form(working, false)).toEqual({})
    expect(validate_page_form(working, true).content_html).toBe(PAGE_MARKER_MESSAGE)
  })

  it('says why a page cannot be deleted yet', () => {
    expect(get_page_delete_block({ system_key: null, placements: [] })).toBe('')
    expect(get_page_delete_block({ system_key: null, placements: ['legal'] })).toContain(
      'zaškrtnutí'
    )
    expect(get_page_delete_block({ system_key: 'privacy', placements: [] })).toContain(
      'web potřebuje'
    )
  })

  it('says what the website does with each system page, none of which can be deleted', () => {
    for (const system_key of ['privacy', 'recognise_violence'] as const) {
      expect(SYSTEM_PAGE_NOTES[system_key]).toContain('nejde smazat')
      expect(get_page_delete_block({ system_key, placements: [] })).toContain('web potřebuje')
    }
  })

  it('tells that the address of the page about recognising violence keeps working', () => {
    const page = {
      id: '2',
      title: 'a',
      status: 'published',
      placements: [],
      documents: [],
    } as const
    const text = (system_key: 'recognise_violence' | null) =>
      get_page_confirmation('unpublish', { ...page, placements: [], documents: [], system_key }, [])
        ?.text
    expect(text('recognise_violence')).toContain('zůstane jen krátká věta s linkou pomoci')
    expect(text('recognise_violence')).not.toContain('přestane fungovat')
    expect(text(null)).toContain('Její adresa přestane fungovat.')
  })

  it.each([
    ['<h3>a</h3><h2>b</h2>', true],
    ['<p>x</p><h3>a</h3>', true],
    ['<h2>a</h2><h3>b</h3>', false],
    ['<p>h3</p>', false],
  ])('subheading first in %s: %s', (html, expected) => {
    expect(has_subheading_without_heading(html)).toBe(expected)
  })

  it('knows the address of each page', () => {
    expect(get_page_path({ system_key: null, slug: 'stiznosti' })).toBe('/informace/stiznosti')
    expect(get_page_path({ system_key: 'recognise_violence', slug: 'jak-poznam-nasili' })).toBe(
      '/jak-poznam-nasili'
    )
  })

  it('names the places a page or a document disappears from', () => {
    expect(
      get_page_confirmation(
        'unpublish',
        {
          id: '3',
          system_key: null,
          title: 'Stížnosti',
          status: 'published',
          placements: ['legal', 'help_anger'],
          documents: [],
        },
        []
      )?.text
    ).toContain('Zmizí ze seznamu Dokumenty v patičce a ze stránky Jak pomáháme (zvládání vzteku).')
    expect(
      get_document_confirmation('unpublish', {
        title: 'Formulář',
        used_in: {
          placements: ['education'],
          pages: [{ id: '3', title: 'Stížnosti', status: 'published' }],
        },
      })?.text
    ).toContain('Zmizí ze stránky Vzdělávání a z příloh stránky „Stížnosti“.')
    expect(
      get_document_confirmation('unpublish', {
        title: 'Formulář',
        used_in: { placements: [], pages: [] },
      })?.text
    ).not.toContain('Zmizí')
  })
})

describe('document form', () => {
  it('allows the working marker in the title of a draft only', () => {
    const form = { title: '[PRACOVNÍ TEXT] Formulář', language: 'cs' } as const
    expect(validate_document_form(form, false)).toEqual({})
    expect(validate_document_form(form, true).title).toBe(PAGE_MARKER_MESSAGE)
    expect(validate_document_form({ ...form, title: 'x'.repeat(121) }, false).title).toContain(
      '120'
    )
  })

  it('says what still uses a document that is to be deleted', () => {
    expect(get_document_delete_block({ used_in: { placements: [], pages: [] } })).toBe('')
    expect(
      get_document_delete_block({
        used_in: {
          placements: ['legal'],
          pages: [{ id: '3', title: 'Stížnosti', status: 'draft' }],
        },
      })
    ).toBe(
      'Smazat půjde, až zrušíte zaškrtnutí všech míst a uložíte to a dokument odeberete z příloh stránky „Stížnosti“.'
    )
  })
})
