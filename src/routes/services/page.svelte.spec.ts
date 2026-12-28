import { afterEach, describe, expect, it, vi } from 'vitest'
import { render } from 'vitest-browser-svelte'
import { get_services, put_service_order } from '$lib/api/services'
import { ApiError } from '$lib/errors'
import { toast } from '$lib/toast.svelte'
import '../../app.css'
import type { AdminService, ServiceGroup } from '../../types/service'
import Page from './+page.svelte'
import OrderPage from './order/+page.svelte'

vi.mock('$lib/api/services', () => ({ get_services: vi.fn(), put_service_order: vi.fn() }))
vi.mock('$app/navigation', () => ({ beforeNavigate: vi.fn(), goto: vi.fn() }))

const NO_TEXTS = { eyebrow: '', description: '', tags: [], detail_html: '' }
const TIMES = { published_at: null, created_at: '', updated_at: '2026-12-01T10:00:00Z' }

const make_service = (id: string, title: string, group: ServiceGroup): AdminService => ({
  id,
  author_id: 1,
  status: id === '1' ? 'published' : 'draft',
  position: 0,
  group,
  title,
  ...NO_TEXTS,
  ...TIMES,
  translations: {
    en: { status: 'missing', is_outdated: false, title: '', ...NO_TEXTS, ...TIMES },
  },
})

const FIRST = make_service('1', 'Sociální', 'violence')
const SECOND = make_service('2', 'Právní', 'violence')
const ADDED = make_service('3', 'Nová', 'violence')
const ANGER = make_service('4', 'Skupina', 'anger')

afterEach(() => {
  toast.clear()
  vi.resetAllMocks()
  vi.restoreAllMocks()
})

describe('list of services', () => {
  it('has a table for each tab of the website with both states', async () => {
    vi.mocked(get_services).mockResolvedValue({ data: [FIRST, SECOND, ANGER] })
    const screen = await render(Page)
    const violence = screen.getByRole('table', { name: /Zažívám násilí v blízkém vztahu/ })
    await expect.element(violence.getByRole('link', { name: 'Sociální' })).toBeVisible()
    expect(violence.getByRole('link').elements()).toHaveLength(2)
    await expect
      .element(violence.getByRole('row', { name: /Sociální/ }))
      .toHaveTextContent(/Publikováno.*Chybí/)
    await expect
      .element(screen.getByRole('table', { name: /Nezvládám vztek/ }).getByRole('link'))
      .toHaveAttribute('href', '/services/4')
  })

  it('says when it cannot be loaded', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.mocked(get_services).mockRejectedValue(new ApiError('Internal server error.', 500))
    const screen = await render(Page)
    await expect.element(screen.getByRole('alert')).toHaveTextContent('se nepodařilo načíst')
  })
})

describe('order of services', () => {
  it('saves only the changed tab and keeps a service added meanwhile', async () => {
    vi.mocked(get_services).mockResolvedValue({ data: [FIRST, SECOND, ANGER] })
    vi.mocked(put_service_order).mockResolvedValue({ data: [SECOND, FIRST, ADDED] })
    const screen = await render(OrderPage)
    const save = screen.getByRole('button', { name: 'Uložit pořadí' })
    await expect.element(save).toBeDisabled()
    await screen.getByRole('button', { name: 'Posunout nahoru: Právní' }).click()

    vi.mocked(get_services).mockResolvedValue({ data: [FIRST, SECOND, ADDED, ANGER] })
    await save.click()
    await expect.element(screen.getByText('Nová')).toBeVisible()
    expect(put_service_order).toHaveBeenCalledExactlyOnceWith({
      group: 'violence',
      ids: ['2', '1', '3'],
    })
    await expect.element(save).toBeDisabled()
  })

  it('explains in Czech that the list changed', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.mocked(get_services).mockResolvedValue({ data: [FIRST, SECOND] })
    vi.mocked(put_service_order).mockRejectedValue(
      new ApiError('Service list changed; reload and try again.', 409)
    )
    const screen = await render(OrderPage)
    await screen.getByRole('button', { name: 'Posunout dolů: Sociální' }).click()
    await screen.getByRole('button', { name: 'Uložit pořadí' }).click()
    await expect.element(screen.getByRole('alert')).toHaveTextContent('mezitím změnil')
  })
})
