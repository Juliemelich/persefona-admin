import { describe, expect, it } from 'vitest'
import { ApiValidationError } from '$lib/errors'
import type { AdminCourse } from '../../types/course'
import {
  get_server_field_errors,
  is_all_caps,
  is_course_form_dirty,
  to_course_form_data,
  to_course_request,
  translate_api_message,
  validate_course_form,
  without_field_errors,
  type CourseFormData,
} from './course-form'

function make_course(overrides: Partial<AdminCourse> = {}): AdminCourse {
  return {
    id: '7',
    author_id: 1,
    status: 'draft',
    position: 0,
    slug: 'pravo-v-praxi',
    field: 'Právo',
    title: 'Právo v praxi',
    lead: 'Jedna věta do karty.',
    hours: 'Jednodenní · 8 vyučovacích hodin',
    meta: ['Akreditace MPSV'],
    detail_lead: 'Anotace.',
    for_whom: ['Sociální pracovníci'],
    outcome: ['Orientace v právu'],
    program: [{ no: '01', title: 'Úvod', text: 'Text bloku.' }],
    lektor: 'Lektorka.',
    published_at: null,
    first_published_at: null,
    created_at: '2026-01-02T03:04:05Z',
    updated_at: '2026-01-02T03:04:05Z',
    ...overrides,
  }
}

function make_form(overrides: Partial<AdminCourse> = {}): CourseFormData {
  return to_course_form_data(make_course(overrides))
}

describe('to_course_request', () => {
  it('trims every value and keeps blank items in their places', () => {
    const form = make_form()
    form.title = '  Právo v praxi  '
    form.meta = [
      { key: 1, value: ' Akreditace MPSV ' },
      { key: 2, value: '  ' },
    ]
    form.program = [{ key: 3, no: ' 01 ', title: ' Úvod ', text: ' Text ' }]

    const request = to_course_request(form)

    expect(request.title).toBe('Právo v praxi')
    expect(request.meta).toEqual(['Akreditace MPSV', ''])
    expect(request.program).toEqual([{ no: '01', title: 'Úvod', text: 'Text' }])
  })

  it('sends no position, slug or status', () => {
    expect(Object.keys(to_course_request(make_form())).sort()).toEqual([
      'detail_lead',
      'field',
      'for_whom',
      'hours',
      'lead',
      'lektor',
      'meta',
      'outcome',
      'program',
      'title',
    ])
  })
})

describe('is_course_form_dirty', () => {
  it('is clean right after loading and after changing only spaces around a value', () => {
    const course = make_course()
    const form = to_course_form_data(course)
    expect(is_course_form_dirty(form, course)).toBe(false)

    form.title = ` ${form.title} `
    expect(is_course_form_dirty(form, course)).toBe(false)
  })

  it('notices edited, added, moved and removed items', () => {
    const course = make_course({ meta: ['A', 'B'] })

    const edited = to_course_form_data(course)
    edited.lead = 'Jiná věta.'
    expect(is_course_form_dirty(edited, course)).toBe(true)

    const added = to_course_form_data(course)
    added.outcome.push({ key: 99, value: 'Nová' })
    expect(is_course_form_dirty(added, course)).toBe(true)

    const moved = to_course_form_data(course)
    moved.meta.reverse()
    expect(is_course_form_dirty(moved, course)).toBe(true)

    const removed = to_course_form_data(course)
    removed.program = []
    expect(is_course_form_dirty(removed, course)).toBe(true)
  })

  it('treats an empty new form as clean', () => {
    expect(is_course_form_dirty(to_course_form_data(null), null)).toBe(false)
  })
})

describe('validate_course_form', () => {
  it('accepts a complete course, also for publishing', () => {
    expect(validate_course_form(make_form(), false)).toEqual({})
    expect(validate_course_form(make_form(), true)).toEqual({})
  })

  it('needs only a title for a draft', () => {
    const empty = to_course_form_data(null)
    expect(validate_course_form(empty, false)).toEqual({ title: 'Zadejte název kurzu.' })

    empty.title = 'Jen název'
    expect(validate_course_form(empty, false)).toEqual({})
  })

  it('asks for what the website shows before publishing', () => {
    const form = to_course_form_data(null)
    form.title = 'Jen název'

    expect(validate_course_form(form, true)).toEqual({
      field: 'Před zveřejněním vyplňte obor.',
      lead: 'Před zveřejněním vyplňte větu do karty.',
      hours: 'Před zveřejněním vyplňte rozsah.',
      detail_lead: 'Před zveřejněním vyplňte anotaci.',
      lektor: 'Před zveřejněním vyplňte lektorky.',
      program: 'Před zveřejněním přidejte do programu aspoň jeden blok.',
    })
  })

  it('applies the layout limits in characters', () => {
    expect(validate_course_form(make_form({ title: 'ž'.repeat(120) }), false).title).toBeUndefined()
    expect(validate_course_form(make_form({ title: 'ž'.repeat(121) }), false).title).toBe(
      'Může mít nejvýše 120 znaků.'
    )
    expect(validate_course_form(make_form({ lead: 'a'.repeat(301) }), false).lead).toBe(
      'Může mít nejvýše 300 znaků.'
    )
    expect(
      validate_course_form(make_form({ program: [{ no: '00001', title: 'A', text: '' }] }), false)[
        'program[0].no'
      ]
    ).toBe('Může mít nejvýše 4 znaky.')
    expect(
      validate_course_form(make_form({ meta: ['1', '2', '3', '4', '5', '6', '7'] }), false).meta
    ).toBe('Seznam může mít nejvýše 6 položek.')
  })

  it('rejects a field written in capitals but lets short abbreviations through', () => {
    expect(is_all_caps('PSYCHOLOGIE · PRÁCE S AGRESÍ')).toBe(true)
    expect(is_all_caps('PR · HR')).toBe(true)
    expect(is_all_caps('PR')).toBe(false)
    expect(is_all_caps('Psychologie · práce s agresí')).toBe(false)
    expect(validate_course_form(make_form({ field: 'PRÁVO' }), false).field).toBe(
      'Pište běžně, ne velkými písmeny. Velká písmena doplní web.'
    )
  })

  it('marks blank and repeated items, ignoring case and spaces', () => {
    const errors = validate_course_form(
      make_form({ for_whom: ['Sociální  pracovníci', '', 'sociální pracovníci'] }),
      false
    )

    expect(errors).toEqual({
      'for_whom[1]': 'Vyplňte položku, nebo ji odeberte.',
      'for_whom[2]': 'Stejná položka už je v seznamu výš.',
    })
  })

  it('explains a tag that repeats the extent', () => {
    expect(
      validate_course_form(
        make_form({ meta: ['Akreditace MPSV', 'jednodenní · 8 vyučovacích hodin'] }),
        false
      )
    ).toEqual({ 'meta[1]': 'Rozsah sem nepište, na webu se ukáže jako první štítek sám.' })
  })

  it('checks every program block', () => {
    const errors = validate_course_form(
      make_form({
        program: [
          { no: '01', title: 'Úvod', text: '' },
          { no: '01', title: '', text: '' },
          { no: '', title: 'Závěr', text: '' },
        ],
      }),
      false
    )

    expect(errors).toEqual({
      'program[1].no': 'Blok se stejným číslem už je v programu výš.',
      'program[1].title': 'Zadejte název bloku.',
      'program[2].no': 'Zadejte číslo bloku.',
    })
  })
})

describe('translate_api_message', () => {
  it.each([
    ['title', 'Title is required.', 'Zadejte název kurzu.'],
    ['title', 'Title is required for publishing.', 'Zadejte název kurzu.'],
    ['lead', 'Lead is required for publishing.', 'Před zveřejněním vyplňte větu do karty.'],
    ['detail_lead', 'Detail lead is required for publishing.', 'Před zveřejněním vyplňte anotaci.'],
    [
      'program',
      'At least one program block is required for publishing.',
      'Před zveřejněním přidejte do programu aspoň jeden blok.',
    ],
    [
      'field',
      'Write the field in normal case; the website capitalises it.',
      'Pište běžně, ne velkými písmeny. Velká písmena doplní web.',
    ],
    ['meta[2]', 'Duplicate item.', 'Stejná položka už je v seznamu výš.'],
    ['program[1].no', 'Duplicate item.', 'Blok se stejným číslem už je v programu výš.'],
    [
      'meta[0]',
      'Must not repeat hours.',
      'Rozsah sem nepište, na webu se ukáže jako první štítek sám.',
    ],
    ['outcome[3]', 'Item must not be blank.', 'Vyplňte položku, nebo ji odeberte.'],
    ['program[0].no', 'Block number is required.', 'Zadejte číslo bloku.'],
    ['program[0].title', 'Block title is required.', 'Zadejte název bloku.'],
    ['title', 'Must not exceed 120 characters.', 'Může mít nejvýše 120 znaků.'],
    ['program[0].no', 'Must not exceed 4 characters.', 'Může mít nejvýše 4 znaky.'],
    ['meta', 'Must not contain more than 6 items.', 'Seznam může mít nejvýše 6 položek.'],
    ['program', 'Must not contain more than 50 blocks.', 'Program může mít nejvýše 50 bloků.'],
  ])('%s: %s', (field, message, expected) => {
    expect(translate_api_message(field, message)).toBe(expected)
  })

  it('never shows an unknown English message', () => {
    expect(translate_api_message('hours', 'Something new.')).toBe('Zkontrolujte rozsah.')
    expect(translate_api_message('for_whom[4]', 'Something new.')).toBe('Zkontrolujte položku.')
    expect(translate_api_message('program[1].text', 'Something new.')).toBe(
      'Zkontrolujte blok programu.'
    )
    expect(translate_api_message('unknown', 'Something new.')).toBe('Zkontrolujte údaje kurzu.')
  })
})

describe('server field errors', () => {
  it('keeps the first message of each field, keyed like the API', () => {
    const error = new ApiValidationError('Validation failed.', [
      { field: 'meta[1]', message: 'Duplicate item.' },
      { field: 'meta[1]', message: 'Must not exceed 60 characters.' },
      { field: 'title', message: 'Title is required.' },
    ])

    expect(get_server_field_errors(error)).toEqual({
      'meta[1]': 'Stejná položka už je v seznamu výš.',
      title: 'Zadejte název kurzu.',
    })
  })

  it('drops the messages of a field together with its items', () => {
    expect(
      without_field_errors({ meta: 'a', 'meta[0]': 'b', 'program[0].no': 'c', title: 'd' }, 'meta')
    ).toEqual({ 'program[0].no': 'c', title: 'd' })
  })
})

describe('working text marker', () => {
  it.each(['lead', 'meta[1]', 'for_whom[0]', 'program[1].text'])(
    'explains the marker at %s',
    (field) => {
      expect(
        translate_api_message(field, 'Remove the working text marker before publishing.')
      ).toContain('smažte značku [PRACOVNÍ TEXT]')
    }
  )
})
