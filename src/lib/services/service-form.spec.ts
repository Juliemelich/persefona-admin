import { describe, expect, it } from 'vitest'
import type { AdminService } from '../../types/service'
import {
  follow_saved_service,
  get_service_confirmation,
  get_service_path,
  get_translation_note,
  is_last_in_group,
  is_service_form_dirty,
  to_service_form,
  to_service_request,
  validate_service_form,
} from './service-form'

const TIMES = { published_at: null, created_at: '', updated_at: '' }

const SERVICE: AdminService = {
  id: '7',
  author_id: 1,
  status: 'draft',
  position: 0,
  group: 'violence',
  title: 'Poradenství',
  eyebrow: 'Začíná se tady',
  description: 'Popis.',
  tags: ['anonymně'],
  detail_html: '<p>Více</p>',
  ...TIMES,
  translations: {
    en: {
      status: 'draft',
      is_outdated: false,
      title: 'Counselling',
      eyebrow: '',
      description: '',
      tags: [],
      detail_html: '',
      ...TIMES,
    },
  },
}

const czech = (changes = {}) => ({ ...to_service_form(SERVICE, 'cs'), ...changes })
const tags = (...values: string[]) => values.map((value, key) => ({ key, value }))

describe('requests', () => {
  it('squashes spaces and drops an empty editor, like the API', () => {
    expect(
      to_service_request(
        czech({ title: ' Právní   pomoc ', tags: tags(' a  b '), detail_html: '<p></p>' })
      )
    ).toEqual({
      group: 'violence',
      title: 'Právní pomoc',
      eyebrow: 'Začíná se tady',
      description: 'Popis.',
      tags: ['a b'],
      detail_html: '',
    })
  })

  it('notices a change of any part, but not of spaces around it', () => {
    expect(is_service_form_dirty(czech({ title: 'Poradenství ' }), czech())).toBe(false)
    expect(is_service_form_dirty(czech({ group: 'anger' }), czech())).toBe(true)
    expect(is_service_form_dirty(czech({ tags: [] }), czech())).toBe(true)
  })

  it('keeps unsaved edits when the service comes back for another reason', () => {
    const form = follow_saved_service(
      czech({ title: 'Rozepsaný název' }),
      czech(),
      czech({ title: 'Cizí název', description: 'Cizí popis.' })
    )
    expect(form.title).toBe('Rozepsaný název')
    expect(form.description).toBe('Cizí popis.')
  })
})

describe('validate_service_form', () => {
  it('lets a draft be incomplete, except for the tab and the title', () => {
    const empty = to_service_form(null, 'cs')
    expect(Object.keys(validate_service_form(empty, 'cs', false))).toEqual(['group', 'title'])
    expect(Object.keys(validate_service_form(empty, 'cs', true))).toEqual([
      'group',
      'title',
      'description',
    ])
    const translation = { ...empty, group: 'violence' as const }
    expect(validate_service_form(translation, 'en', false)).toEqual({})
    expect(Object.keys(validate_service_form(translation, 'en', true))).toEqual([
      'title',
      'description',
    ])
  })

  it.each([
    [{ title: 'x'.repeat(81) }, 'title'],
    [{ eyebrow: 'x'.repeat(31) }, 'eyebrow'],
    [{ eyebrow: 'ZAČÍNÁ SE TADY' }, 'eyebrow'],
    [{ description: 'x'.repeat(401) }, 'description'],
    [{ tags: tags('a', 'b', 'c', 'd', 'e', 'f') }, 'tags'],
    [{ tags: tags('a', ' ') }, 'tags[1]'],
    [{ tags: tags('Anonymně', 'anonymně') }, 'tags[1]'],
    [{ tags: tags('x'.repeat(41)) }, 'tags[0]'],
    [{ detail_html: `<p>${'x'.repeat(10_000)}</p>` }, 'detail_html'],
  ])('refuses %j', (changes, field) => {
    expect(Object.keys(validate_service_form(czech(changes), 'cs', false))).toEqual([field])
  })

  it('refuses both markers in every part and language, only for the website', () => {
    const marked = (marker: string) =>
      czech({
        title: `${marker} a`,
        eyebrow: marker,
        description: marker,
        tags: tags(marker),
        detail_html: `<p><strong>${marker}</strong></p>`,
      })
    const every_field = ['title', 'eyebrow', 'description', 'tags[0]', 'detail_html']
    const working_text = marked('[Pracovní text]')
    const working_draft = marked('[Working draft]')
    for (const language of ['cs', 'en'] as const) {
      for (const form of [working_text, working_draft]) {
        expect(Object.keys(validate_service_form(form, language, true))).toEqual(every_field)
      }
    }
    expect(validate_service_form(working_text, 'cs', false)).toEqual({})
  })
})

describe('texts about the website', () => {
  const published = { ...SERVICE, status: 'published' as const }

  it('leads to the tab of the service', () => {
    expect(get_service_path('violence', 'cs')).toBe('/jak-pomahame')
    expect(get_service_path('anger', 'cs')).toBe('/jak-pomahame?sluzba=vztek')
    expect(get_service_path('anger', 'en')).toBe('/en/how-we-help?service=anger')
  })

  it('knows the last published service of a tab', () => {
    const others = [
      published,
      { ...SERVICE, id: '8' },
      { ...published, id: '9', group: 'anger' as const },
    ]
    expect(is_last_in_group(published, others)).toBe(true)
    expect(is_last_in_group(published, [...others, { ...published, id: '10' }])).toBe(false)
    expect(is_last_in_group(SERVICE, others)).toBe(false)
  })

  it('warns about an empty tab before the last service goes', () => {
    for (const action of ['unpublish', 'delete'] as const) {
      const ask = (is_last: boolean) =>
        get_service_confirmation(action, published, { language: 'cs', is_last })?.text
      expect(ask(true)).toContain('nezůstane žádná služba')
      expect(ask(false)).not.toContain('nezůstane žádná služba')
      expect(ask(false)).toContain('„Poradenství“')
    }
  })

  it('says when a published translation waits for its Czech service', () => {
    const with_translation = (service: AdminService) => ({
      ...service,
      translations: { en: { ...service.translations.en, status: 'published' as const } },
    })
    expect(get_translation_note(SERVICE)).toBe('Na anglické stránce služba není.')
    expect(get_translation_note(with_translation(SERVICE))).toContain('až zveřejníte i českou')
    expect(get_translation_note(with_translation(published))).toContain('Na anglické stránce')
  })
})
