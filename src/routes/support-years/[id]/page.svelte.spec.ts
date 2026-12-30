import { afterEach, describe, expect, it, vi } from 'vitest'
import { render } from 'vitest-browser-svelte'
import { get_projects } from '$lib/api/projects'
import {
  get_support_year,
  publish_support_year,
  put_support_year_projects,
} from '$lib/api/support-years'
import { ApiValidationError } from '$lib/errors'
import { toast } from '$lib/toast.svelte'
import '../../../app.css'
import type { AdminProject, AdminSupportYear } from '../../../types/support'
import Page from './+page.svelte'

vi.mock('$lib/api/support-years', () => ({
  get_support_year: vi.fn(),
  patch_support_year: vi.fn(),
  put_support_year_projects: vi.fn(),
  publish_support_year: vi.fn(),
  unpublish_support_year: vi.fn(),
  delete_support_year: vi.fn(),
}))
vi.mock('$lib/api/projects', () => ({ get_projects: vi.fn() }))
vi.mock('$app/navigation', () => ({
  beforeNavigate: vi.fn(),
  goto: vi.fn().mockResolvedValue(undefined),
}))

function make_project(id: string, title: string, years: number[] = []): AdminProject {
  return {
    id,
    title,
    perex: 'Popis.',
    starts_on: '2026-01-01',
    ends_on: null,
    funder_id: null,
    funder_name: id === '1' ? 'Nadace' : null,
    years,
    created_at: '2026-12-01T10:00:00Z',
    updated_at: '2026-12-01T10:00:00Z',
  }
}

const as_item = ({ id, title, starts_on, ends_on, funder_name }: AdminProject) => ({
  id,
  title,
  starts_on,
  ends_on,
  funder_name,
})

const ALPHA = make_project('1', 'Alfa', [2026])
const BETA = make_project('2', 'Beta', [2026])
const GAMMA = make_project('3', 'Gama', [2025])

function make_year(overrides: Partial<AdminSupportYear> = {}): AdminSupportYear {
  return {
    id: '4',
    year: 2026,
    intro: '',
    status: 'draft',
    published_at: null,
    projects: [as_item(ALPHA), as_item(BETA)],
    created_at: '2026-12-01T10:00:00Z',
    updated_at: '2026-12-01T10:00:00Z',
    ...overrides,
  }
}

async function render_page(year = make_year()) {
  vi.mocked(get_support_year).mockResolvedValue({ data: year })
  vi.mocked(get_projects).mockResolvedValue({ data: [ALPHA, BETA, GAMMA] })
  const screen = await render(Page, { params: { id: '4' } } as never)
  await expect.element(screen.getByRole('heading', { level: 1, name: /2026/ })).toBeVisible()
  return screen
}

afterEach(() => {
  toast.clear()
  vi.mocked(get_support_year).mockReset()
  vi.mocked(get_projects).mockReset()
  vi.mocked(put_support_year_projects).mockReset()
  vi.mocked(publish_support_year).mockReset()
  vi.restoreAllMocks()
})

describe('support year page', () => {
  it('adds a project, moves it up and saves the whole list in one request', async () => {
    vi.mocked(put_support_year_projects).mockImplementation(async (_id, { project_ids }) => ({
      data: make_year({
        projects: project_ids.map((id) =>
          as_item([ALPHA, BETA, GAMMA].find((project) => project.id === id)!)
        ),
      }),
    }))
    const screen = await render_page()
    const save = screen.getByRole('button', { name: 'Uložit projekty' })
    await expect.element(save).toBeDisabled()

    // Only the projects not in the year are offered.
    const select = screen.getByLabelText('Přidat projekt')
    expect(
      [...(select.element() as HTMLSelectElement).options].map(({ textContent }) => textContent)
    ).toEqual(['Vyberte projekt', 'Gama (od 1. 1. 2026)'])
    await select.selectOptions('3')
    await screen.getByRole('button', { name: 'Přidat', exact: true }).click()
    await expect.element(select).toHaveFocus()

    await screen.getByRole('button', { name: 'Posunout nahoru: Gama' }).click()
    await save.click()

    expect(put_support_year_projects).toHaveBeenCalledWith('4', { project_ids: ['1', '3', '2'] })
    expect(toast.items.map(({ text }) => text)).toContain('Projekty byly uloženy.')
    await expect.element(save).toBeDisabled()
  })

  it('removes a project only after a confirmation and moves the focus', async () => {
    const screen = await render_page()

    await screen.getByRole('button', { name: 'Odebrat z roku: Alfa' }).click()
    const dialog = screen.getByRole('dialog', { name: 'Odebrat projekt z roku' })
    await expect.element(dialog).toBeVisible()
    await dialog.getByRole('button', { name: 'Odebrat z roku' }).click()

    await expect.element(screen.getByText('Alfa', { exact: true })).not.toBeInTheDocument()
    await expect.element(screen.getByRole('button', { name: 'Odebrat z roku: Beta' })).toHaveFocus()
    await expect.element(screen.getByRole('button', { name: 'Uložit projekty' })).toBeEnabled()
  })

  it('warns that a published year without projects is not on the website', async () => {
    const screen = await render_page(make_year({ status: 'published', projects: [] }))

    await expect.element(screen.getByText('Rok na webu není vidět')).toBeVisible()
  })

  it('warns before the last project of a published year is removed', async () => {
    const screen = await render_page(make_year({ status: 'published', projects: [as_item(ALPHA)] }))

    await screen.getByRole('button', { name: 'Odebrat z roku: Alfa' }).click()
    await expect.element(screen.getByText(/rok pak na webu nebude vidět/)).toBeVisible()
  })

  it('allows publishing only with saved projects', async () => {
    const screen = await render_page(make_year({ projects: [] }))

    await expect.element(screen.getByRole('button', { name: 'Publikovat' })).toBeDisabled()
    await expect
      .element(
        screen.getByText('Publikovat půjde, až do roku přidáte a uložíte aspoň jeden projekt.')
      )
      .toBeVisible()
  })

  it('names the project the API refused', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.mocked(put_support_year_projects).mockRejectedValue(
      new ApiValidationError('Validation failed.', [
        { field: 'project_ids[1]', message: 'Project not found.' },
      ])
    )
    const screen = await render_page()

    await screen.getByRole('button', { name: 'Posunout dolů: Alfa' }).click()
    await screen.getByRole('button', { name: 'Uložit projekty' }).click()

    await expect.element(screen.getByText(/Alfa: Projekt už neexistuje/)).toBeVisible()
  })
})
