import { afterEach, describe, expect, it, vi } from 'vitest'
import { render } from 'vitest-browser-svelte'
import { get_course, put_course, unpublish_course } from '$lib/api/courses'
import { ApiError } from '$lib/errors'
import { toast } from '$lib/toast.svelte'
import '../../../app.css'
import type { AdminCourse } from '../../../types/course'
import Page from './+page.svelte'

vi.mock('$lib/api/courses', () => ({
  get_course: vi.fn(),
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
    id: '7',
    author_id: 1,
    status: 'published',
    position: 0,
    slug: 'pravo-v-praxi',
    field: 'Právo',
    title: 'Právo v praxi',
    lead: 'Jedna věta do karty.',
    hours: 'Jednodenní · 8 vyučovacích hodin',
    meta: ['Akreditace MPSV'],
    detail_lead: 'Anotace.',
    for_whom: [],
    outcome: [],
    program: [{ no: '01', title: 'Úvod', text: '' }],
    lektor: 'Lektorka.',
    published_at: '2026-03-15T10:30:00Z',
    first_published_at: '2026-03-15T10:30:00Z',
    created_at: '2026-01-02T03:04:05Z',
    updated_at: '2026-01-02T03:04:05Z',
    ...overrides,
  }
}

async function render_page() {
  const screen = await render(Page, { params: { id: '7' } } as never)
  await expect.element(screen.getByRole('textbox', { name: 'Název', exact: true })).toBeVisible()
  return screen
}

afterEach(() => {
  toast.clear()
  vi.mocked(get_course).mockReset()
  vi.mocked(put_course).mockReset()
  vi.mocked(unpublish_course).mockReset()
  vi.restoreAllMocks()
})

describe('edit course page', () => {
  it('shows the web address of a published course and saves only after a change', async () => {
    vi.mocked(get_course).mockResolvedValue({ data: make_course() })
    vi.mocked(put_course).mockImplementation((_, request) =>
      Promise.resolve({ data: make_course({ lead: request.lead }) })
    )
    const screen = await render_page()

    await expect.element(screen.getByText('/vzdelavani/pravo-v-praxi')).toBeVisible()
    const save = screen.getByRole('button', { name: 'Uložit změny' })
    await expect.element(save).toBeDisabled()

    await screen.getByRole('textbox', { name: 'Jedna věta do karty' }).fill('Nová věta.')
    await expect.element(save).toBeEnabled()
    await save.click()

    expect(put_course).toHaveBeenCalledWith('7', expect.objectContaining({ lead: 'Nová věta.' }))
    await expect.element(save).toBeDisabled()
    expect(toast.items.map(({ text }) => text)).toEqual(['Změny byly uloženy.'])
  })

  it('keeps a published course complete', async () => {
    vi.mocked(get_course).mockResolvedValue({ data: make_course() })
    const screen = await render_page()

    await screen.getByRole('button', { name: 'Odebrat blok 1' }).click()
    await screen.getByRole('button', { name: 'Uložit změny' }).click()

    await expect.element(screen.getByRole('alert')).toHaveTextContent('jde uložit jen celý')
    expect(put_course).not.toHaveBeenCalled()
  })

  it('says when the course does not exist', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.mocked(get_course).mockRejectedValue(new ApiError('Course not found.', 404))

    const screen = await render(Page, { params: { id: '7' } } as never)

    await expect.element(screen.getByRole('alert')).toHaveTextContent('Kurz nebyl nalezen.')
  })
})
