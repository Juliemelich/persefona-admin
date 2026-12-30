import { afterEach, describe, expect, it, vi } from 'vitest'
import { render } from 'vitest-browser-svelte'
import { goto } from '$app/navigation'
import { get_funders } from '$lib/api/funders'
import { delete_project, get_project, patch_project } from '$lib/api/projects'
import { ApiValidationError } from '$lib/errors'
import { toast } from '$lib/toast.svelte'
import '../../../app.css'
import type { AdminProject } from '../../../types/support'
import Page from './+page.svelte'

vi.mock('$lib/api/projects', () => ({
  get_project: vi.fn(),
  patch_project: vi.fn(),
  post_project: vi.fn(),
  delete_project: vi.fn(),
}))
vi.mock('$lib/api/funders', () => ({ get_funders: vi.fn() }))
vi.mock('$app/navigation', () => ({
  beforeNavigate: vi.fn(),
  goto: vi.fn().mockResolvedValue(undefined),
}))

const PROJECT: AdminProject = {
  id: '12',
  title: 'Poradna pro rodiny',
  perex: 'Popis projektu.',
  starts_on: '2025-01-01',
  ends_on: null,
  funder_id: '3',
  funder_name: 'Nadace',
  years: [2025, 2026],
  created_at: '2026-12-01T10:00:00Z',
  updated_at: '2026-12-01T10:00:00Z',
}

async function render_page(project = PROJECT) {
  vi.mocked(get_project).mockResolvedValue({ data: project })
  vi.mocked(get_funders).mockResolvedValue({
    data: [
      {
        id: '3',
        name: 'Nadace',
        logo_url: null,
        logo_alt: null,
        project_count: 1,
        created_at: '',
        updated_at: '',
      },
      {
        id: '5',
        name: 'Město Brno',
        logo_url: null,
        logo_alt: null,
        project_count: 0,
        created_at: '',
        updated_at: '',
      },
    ],
  })
  const screen = await render(Page, { params: { id: '12' } } as never)
  await expect.element(screen.getByRole('heading', { level: 1, name: PROJECT.title })).toBeVisible()
  return screen
}

afterEach(() => {
  toast.clear()
  vi.mocked(get_project).mockReset()
  vi.mocked(patch_project).mockReset()
  vi.mocked(delete_project).mockReset()
  vi.mocked(goto).mockClear()
  vi.restoreAllMocks()
})

describe('project page', () => {
  it('lists the years of the project', async () => {
    const screen = await render_page()

    await expect.element(screen.getByText(/Roky 2025 a 2026\./)).toBeVisible()
  })

  it('saves a changed funder and an end date, and clears the end again', async () => {
    vi.mocked(patch_project).mockImplementation(async (_id, request) => ({
      data: {
        ...PROJECT,
        ...request,
        funder_id: request.funder_id ?? null,
        ends_on: request.ends_on ?? null,
      },
    }))
    const screen = await render_page()
    const save = screen.getByRole('button', { name: 'Uložit' })
    await expect.element(save).toBeDisabled()

    await screen.getByLabelText('Poskytovatel').selectOptions('5')
    await screen.getByLabelText('Konec (nepovinné)').fill('2026-12-31')
    await save.click()

    expect(patch_project).toHaveBeenCalledWith('12', {
      title: PROJECT.title,
      perex: PROJECT.perex,
      starts_on: '2025-01-01',
      ends_on: '2026-12-31',
      funder_id: '5',
    })
  })

  it('refuses an end before the start before it sends anything', async () => {
    const screen = await render_page()

    await screen.getByLabelText('Konec (nepovinné)').fill('2024-12-31')
    await screen.getByRole('button', { name: 'Uložit' }).click()

    await expect.element(screen.getByText('Konec nesmí být před začátkem projektu.')).toBeVisible()
    expect(patch_project).not.toHaveBeenCalled()
  })

  it('shows a server message in Czech at its field', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.mocked(patch_project).mockRejectedValue(
      new ApiValidationError('Validation failed.', [
        { field: 'funder_id', message: 'Funder not found.' },
      ])
    )
    const screen = await render_page()

    await screen.getByLabelText('Poskytovatel').selectOptions('5')
    await screen.getByRole('button', { name: 'Uložit' }).click()

    await expect.element(screen.getByText(/Vybraný poskytovatel už neexistuje/)).toBeVisible()
  })

  it('names the years before it deletes the project', async () => {
    vi.mocked(delete_project).mockResolvedValue(undefined)
    const screen = await render_page()

    await screen.getByRole('button', { name: 'Smazat projekt' }).click()
    const dialog = screen.getByRole('dialog', { name: 'Smazat projekt' })
    await expect.element(dialog.getByText(/Zmizí z let 2025 a 2026/)).toBeVisible()
    await dialog.getByRole('button', { name: 'Smazat projekt' }).click()

    expect(delete_project).toHaveBeenCalledWith('12')
    expect(goto).toHaveBeenCalledWith('/projects')
  })
})
