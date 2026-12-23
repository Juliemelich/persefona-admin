import { afterEach, describe, expect, it, vi } from 'vitest'
import { userEvent } from 'vitest/browser'
import { render } from 'vitest-browser-svelte'
import {
  delete_course,
  get_all_courses,
  publish_course,
  put_course_order,
  unpublish_course,
} from '$lib/api/courses'
import { ApiError } from '$lib/errors'
import { toast } from '$lib/toast.svelte'
import '../../app.css'
import type { AdminCourse, CourseStatus } from '../../types/course'
import Page from './+page.svelte'

vi.mock('$lib/api/courses', () => ({
  get_all_courses: vi.fn(),
  publish_course: vi.fn(),
  unpublish_course: vi.fn(),
  delete_course: vi.fn(),
  put_course_order: vi.fn(),
}))

function make_course(id: number, status: CourseStatus = 'draft'): AdminCourse {
  return {
    id: String(id),
    author_id: 1,
    status,
    position: id,
    slug: `kurz-${id}`,
    field: 'Právo',
    title: `Kurz ${id}`,
    lead: '',
    hours: '',
    meta: [],
    detail_lead: '',
    for_whom: [],
    outcome: [],
    program: [],
    lektor: '',
    published_at: status === 'published' ? '2026-03-15T10:30:00Z' : null,
    first_published_at: null,
    created_at: '2026-01-02T03:04:05Z',
    updated_at: '2026-02-01T08:00:00Z',
  }
}

const toast_texts = () => toast.items.map(({ text }) => text)

afterEach(() => {
  toast.clear()
  vi.mocked(get_all_courses).mockReset()
  vi.mocked(publish_course).mockReset()
  vi.mocked(unpublish_course).mockReset()
  vi.mocked(delete_course).mockReset()
  vi.mocked(put_course_order).mockReset()
  vi.restoreAllMocks()
})

describe('courses page', () => {
  it('lists drafts and published courses together in the order of the website', async () => {
    vi.mocked(get_all_courses).mockResolvedValue([make_course(3, 'published'), make_course(1)])

    const screen = await render(Page)

    const table = screen.getByRole('table', { name: /Všechny kurzy/ })
    await expect.element(table).toBeVisible()
    const rows = table.getByRole('row').all()
    expect(rows[1].element().textContent).toContain('Kurz 3')
    expect(rows[2].element().textContent).toContain('Kurz 1')
    await expect.element(screen.getByRole('link', { name: 'Nový kurz' })).toBeVisible()
  })

  it('shows an error when the list cannot be loaded', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.mocked(get_all_courses).mockRejectedValue(new TypeError('Failed to fetch'))

    const screen = await render(Page)

    await expect.element(screen.getByRole('alert')).toHaveTextContent('Kurzy se nepodařilo načíst.')
  })

  it('saves a new order and goes back to the table', async () => {
    vi.mocked(get_all_courses).mockResolvedValue([make_course(1), make_course(2), make_course(3)])
    vi.mocked(put_course_order).mockResolvedValue({
      data: [make_course(1), make_course(3), make_course(2)],
    })

    const screen = await render(Page)
    await screen.getByRole('button', { name: 'Upravit pořadí' }).click()

    const heading = screen.getByRole('heading', { name: 'Pořadí kurzů' })
    await expect.element(heading).toHaveFocus()
    const save = screen.getByRole('button', { name: 'Uložit pořadí' })
    await expect.element(save).toBeDisabled()

    await screen.getByRole('button', { name: 'Posunout nahoru: Kurz 3' }).click()
    await save.click()

    expect(put_course_order).toHaveBeenCalledWith(['1', '3', '2'])
    await expect.element(screen.getByRole('table', { name: /Všechny kurzy/ })).toBeVisible()
    await expect.element(screen.getByRole('button', { name: 'Upravit pořadí' })).toHaveFocus()
    expect(toast_texts()).toEqual(['Pořadí kurzů bylo uloženo.'])
  })

  it('cancels the order without saving it', async () => {
    vi.mocked(get_all_courses).mockResolvedValue([make_course(1), make_course(2)])

    const screen = await render(Page)
    await screen.getByRole('button', { name: 'Upravit pořadí' }).click()
    await screen.getByRole('button', { name: 'Posunout nahoru: Kurz 2' }).click()
    await screen.getByRole('button', { name: 'Zrušit' }).click()

    expect(put_course_order).not.toHaveBeenCalled()
    const rows = screen.getByRole('table').getByRole('row').all()
    expect(rows[1].element().textContent).toContain('Kurz 1')
  })

  it('reloads the list when it changed meanwhile and keeps the order editable', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.mocked(get_all_courses)
      .mockResolvedValueOnce([make_course(1), make_course(2)])
      .mockResolvedValueOnce([make_course(1), make_course(2), make_course(4)])
    vi.mocked(put_course_order).mockRejectedValue(
      new ApiError('Course list changed; reload and try again.', 409)
    )

    const screen = await render(Page)
    await screen.getByRole('button', { name: 'Upravit pořadí' }).click()
    await screen.getByRole('button', { name: 'Posunout nahoru: Kurz 2' }).click()
    await screen.getByRole('button', { name: 'Uložit pořadí' }).click()

    await expect
      .element(screen.getByRole('alert'))
      .toHaveTextContent('Seznam kurzů se mezitím změnil.')
    await expect.element(screen.getByText('Kurz 4')).toBeVisible()
    await expect.element(screen.getByRole('button', { name: 'Uložit pořadí' })).toBeDisabled()
  })

  it('asks before deleting a course and reloads the list after it', async () => {
    vi.mocked(get_all_courses)
      .mockResolvedValueOnce([make_course(1)])
      .mockResolvedValueOnce([])
    vi.mocked(delete_course).mockResolvedValue(undefined)

    const screen = await render(Page)
    await screen.getByRole('button', { name: 'Smazat kurz Kurz 1' }).click()
    const dialog = screen.getByRole('dialog', { name: 'Smazat kurz' })
    await expect.element(dialog).toBeVisible()
    await dialog.getByRole('button', { name: 'Smazat' }).click()

    expect(delete_course).toHaveBeenCalledWith('1')
    await expect.element(screen.getByText('Zatím tu není žádný kurz.')).toBeVisible()
    expect(toast_texts()).toEqual(['Kurz byl smazán.'])
    await userEvent.keyboard('{Escape}')
  })
})
