import { afterEach, describe, expect, it, vi } from 'vitest'
import { render } from 'vitest-browser-svelte'
import { delete_funder_logo, get_funder, put_funder_logo } from '$lib/api/funders'
import { ApiValidationError } from '$lib/errors'
import { toast } from '$lib/toast.svelte'
import '../../../app.css'
import type { AdminFunder } from '../../../types/support'
import Page from './+page.svelte'

vi.mock('$lib/api/funders', () => ({
  get_funder: vi.fn(),
  patch_funder: vi.fn(),
  delete_funder: vi.fn(),
  put_funder_logo: vi.fn(),
  delete_funder_logo: vi.fn(),
}))
vi.mock('$app/navigation', () => ({
  beforeNavigate: vi.fn(),
  goto: vi.fn().mockResolvedValue(undefined),
}))

// A 1×1 transparent PNG, so the preview images load.
const LOGO_URL =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=='

function make_funder(overrides: Partial<AdminFunder> = {}): AdminFunder {
  return {
    id: '3',
    name: 'Nadace',
    logo_url: null,
    logo_alt: null,
    project_count: 0,
    created_at: '2026-12-01T10:00:00Z',
    updated_at: '2026-12-01T10:00:00Z',
    ...overrides,
  }
}

// A real PNG of the given size, so the page reads its dimensions like those of a picked logo.
async function make_logo(width: number, height: number) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const blob = await new Promise<Blob>((resolve) => canvas.toBlob((b) => resolve(b!), 'image/png'))
  return new File([blob], 'logo.png', { type: 'image/png' })
}

async function render_page(funder = make_funder()) {
  vi.mocked(get_funder).mockResolvedValue({ data: funder })
  const screen = await render(Page, { params: { id: '3' } } as never)
  await expect.element(screen.getByRole('heading', { level: 1, name: funder.name })).toBeVisible()
  return screen
}

afterEach(() => {
  toast.clear()
  vi.mocked(get_funder).mockReset()
  vi.mocked(put_funder_logo).mockReset()
  vi.mocked(delete_funder_logo).mockReset()
  vi.restoreAllMocks()
})

describe('funder page', () => {
  it('shows the logo on white and on grey', async () => {
    const screen = await render_page(make_funder({ logo_url: LOGO_URL }))

    await expect
      .element(screen.getByRole('img', { name: 'Logo poskytovatele Nadace na bílém podkladu' }))
      .toBeVisible()
    await expect
      .element(screen.getByRole('img', { name: 'Logo poskytovatele Nadace na šedém podkladu' }))
      .toBeVisible()
  })

  it('warns about a very wide, narrow logo but uploads it anyway', async () => {
    vi.mocked(put_funder_logo).mockResolvedValue({ data: make_funder({ logo_url: LOGO_URL }) })
    const screen = await render_page()

    await screen.getByLabelText('Vybrat logo').upload(await make_logo(390, 50))

    await expect.element(screen.getByText('Logo je užší, než doporučujeme')).toBeVisible()
    await expect.element(screen.getByText('Logo je hodně široké')).toBeVisible()
    expect(put_funder_logo).toHaveBeenCalledWith('3', expect.any(File), expect.any(Object))
    expect(toast.items.map(({ text }) => text)).toContain('Logo bylo nahráno.')
  })

  it('gives no warning for a logo that fits the website box', async () => {
    vi.mocked(put_funder_logo).mockResolvedValue({ data: make_funder({ logo_url: LOGO_URL }) })
    const screen = await render_page()

    await screen.getByLabelText('Vybrat logo').upload(await make_logo(600, 200))

    expect(put_funder_logo).toHaveBeenCalled()
    await expect.element(screen.getByText('Logo je hodně široké')).not.toBeInTheDocument()
  })

  it('shows the API reason for a refused SVG in Czech', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.mocked(put_funder_logo).mockRejectedValue(
      new ApiValidationError('Validation failed.', [
        { field: 'file', message: 'File must be a PNG, WebP or JPEG image. Convert SVG to PNG.' },
      ])
    )
    const screen = await render_page()

    await screen
      .getByLabelText('Vybrat logo')
      .upload(new File(['<svg/>'], 'logo.svg', { type: 'image/svg+xml' }))

    await expect
      .element(screen.getByText('Logo musí být obrázek PNG, WebP nebo JPEG. SVG převeďte na PNG.'))
      .toBeVisible()
  })

  it('removes the logo only after a confirmation', async () => {
    vi.mocked(delete_funder_logo).mockResolvedValue({ data: make_funder() })
    const screen = await render_page(make_funder({ logo_url: LOGO_URL }))

    await screen.getByRole('button', { name: 'Odstranit logo' }).click()
    const dialog = screen.getByRole('dialog', { name: 'Odstranit logo' })
    await expect.element(dialog).toBeVisible()
    expect(delete_funder_logo).not.toHaveBeenCalled()
    await dialog.getByRole('button', { name: 'Odstranit logo' }).click()

    expect(delete_funder_logo).toHaveBeenCalledWith('3')
    await expect.element(screen.getByLabelText('Vybrat logo')).toHaveFocus()
  })

  it('does not offer deleting a funder with projects', async () => {
    const screen = await render_page(make_funder({ project_count: 2 }))

    await expect
      .element(screen.getByRole('button', { name: 'Smazat poskytovatele' }))
      .toBeDisabled()
    await expect.element(screen.getByText(/Poskytovatel má 2 projekty/)).toBeVisible()
  })
})
