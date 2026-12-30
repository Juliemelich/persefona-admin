import { afterEach, describe, expect, it, vi } from 'vitest'
import { render } from 'vitest-browser-svelte'
import { goto } from '$app/navigation'
import { post_course, publish_course } from '$lib/api/courses'
import { ApiValidationError } from '$lib/errors'
import { toast } from '$lib/toast.svelte'
import '../../../app.css'
import type { AdminCourse } from '../../../types/course'
import Page from './+page.svelte'

vi.mock('$lib/api/courses', () => ({
  post_course: vi.fn(),
  put_course: vi.fn(),
  publish_course: vi.fn(),
  unpublish_course: vi.fn(),
  delete_course: vi.fn(),
}))
vi.mock('$app/navigation', () => ({
  beforeNavigate: vi.fn(),
  goto: vi.fn().mockResolvedValue(undefined),
}))

function make_course(overrides: Partial<AdminCourse> = {}): AdminCourse {
  return {
    id: '12',
    author_id: 1,
    status: 'draft',
    position: 5,
    slug: 'novy-kurz',
    field: '',
    title: 'Nový kurz',
    lead: '',
    hours: '',
    meta: [],
    detail_lead: '',
    for_whom: [],
    outcome: [],
    program: [],
    lektor: '',
    published_at: null,
    first_published_at: null,
    created_at: '2026-01-02T03:04:05Z',
    updated_at: '2026-01-02T03:04:05Z',
    ...overrides,
  }
}

afterEach(() => {
  toast.clear()
  vi.mocked(post_course).mockReset()
  vi.mocked(publish_course).mockReset()
  vi.mocked(goto).mockClear()
  vi.restoreAllMocks()
})

describe('new course page', () => {
  it('counts the characters of the title against the limit of 120', async () => {
    const screen = await render(Page)
    const title = screen.getByRole('textbox', { name: 'Název', exact: true })

    await expect.element(title).toHaveAccessibleDescription('0 / 120 znaků')
    await title.fill('ž'.repeat(121))
    await title.element().blur()

    await expect.element(screen.getByText('121 / 120 znaků')).toBeVisible()
    await expect.element(title).toHaveAttribute('aria-invalid', 'true')
    await expect
      .element(title)
      .toHaveAccessibleDescription('Může mít nejvýše 120 znaků. 121 / 120 znaků')
  })

  it('saves a draft with only a title and opens it for editing', async () => {
    vi.mocked(post_course).mockResolvedValue({ data: make_course() })
    const screen = await render(Page)

    const save = screen.getByRole('button', { name: 'Uložit koncept' })
    await expect.element(save).toBeDisabled()
    await screen.getByRole('textbox', { name: 'Název', exact: true }).fill('Nový kurz')
    await save.click()

    expect(post_course).toHaveBeenCalledWith({
      title: 'Nový kurz',
      field: '',
      lead: '',
      hours: '',
      meta: [],
      detail_lead: '',
      for_whom: [],
      outcome: [],
      program: [],
      lektor: '',
    })
    expect(goto).toHaveBeenCalledWith('/courses/12', { replaceState: true })
    expect(toast.items.map(({ text }) => text)).toEqual(['Koncept byl vytvořen.'])
  })

  it('shows what publishing needs without sending anything', async () => {
    const screen = await render(Page)
    await screen.getByRole('textbox', { name: 'Název', exact: true }).fill('Nový kurz')
    await screen.getByRole('button', { name: 'Publikovat' }).click()

    await expect.element(screen.getByRole('alert')).toHaveTextContent('Kurz zatím nejde publikovat')
    await expect
      .element(screen.getByRole('textbox', { name: 'Rozsah' }))
      .toHaveAccessibleDescription('Před publikováním vyplňte rozsah.')
    await expect
      .element(screen.getByText('Před publikováním přidejte do programu aspoň jeden blok.'))
      .toBeVisible()
    expect(post_course).not.toHaveBeenCalled()
  })

  it('shows the API field messages in Czech at their rows', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.mocked(post_course).mockRejectedValue(
      new ApiValidationError('Validation failed.', [
        { field: 'meta[0]', message: 'Must not repeat hours.' },
        { field: 'field', message: 'Something the admin does not know yet.' },
      ])
    )
    const screen = await render(Page)

    await screen.getByRole('textbox', { name: 'Název', exact: true }).fill('Nový kurz')
    await screen.getByRole('button', { name: 'Přidat štítek' }).click()
    await screen.getByRole('textbox', { name: 'Štítky, položka 1' }).fill('Akreditace MPSV')
    await screen.getByRole('button', { name: 'Uložit koncept' }).click()

    await expect
      .element(screen.getByRole('textbox', { name: 'Štítky, položka 1' }))
      .toHaveAccessibleDescription('Rozsah sem nepište, na webu se ukáže jako první štítek sám.')
    await expect
      .element(screen.getByRole('textbox', { name: 'Obor' }))
      .toHaveAccessibleDescription('Zkontrolujte obor.')
    await expect
      .element(screen.getByRole('alert'))
      .toHaveTextContent('Server odmítl některé údaje.')
  })

  it('adds a program block and focuses its first field', async () => {
    const screen = await render(Page)

    await screen.getByRole('button', { name: 'Přidat blok' }).click()

    await expect.element(screen.getByRole('group', { name: 'Blok 1' })).toBeVisible()
    await expect.element(screen.getByRole('textbox', { name: 'Číslo' })).toHaveFocus()
  })
})
