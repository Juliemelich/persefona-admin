import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { render } from 'vitest-browser-svelte'
import { beforeNavigate, goto } from '$app/navigation'
import {
  delete_media_item,
  get_media_item,
  get_media_items,
  post_media_item,
  publish_media_item,
  put_media_item,
  unpublish_media_item,
} from '$lib/api/media'
import { ApiError, ApiValidationError } from '$lib/errors'
import { toast } from '$lib/toast.svelte'
import '../../app.css'
import type { AdminMediaItem } from '../../types/media'
import Page from './+page.svelte'
import DetailPage from './[id]/+page.svelte'
import NewPage from './new/+page.svelte'

vi.mock('$env/dynamic/public', () => ({
  env: { PUBLIC_WEB_BASE_URL: 'https://web.example.test/' },
}))
vi.mock('$lib/api/media', () => ({
  delete_media_item: vi.fn(),
  get_media_item: vi.fn(),
  get_media_items: vi.fn(),
  post_media_item: vi.fn(),
  publish_media_item: vi.fn(),
  put_media_item: vi.fn(),
  unpublish_media_item: vi.fn(),
}))
vi.mock('$app/navigation', () => ({ beforeNavigate: vi.fn(), goto: vi.fn() }))
vi.mock('$app/paths', () => ({
  resolve: (path: string, params?: { id: string }) => path.replace('[id]', params?.id ?? ''),
}))

const REQUEST = {
  outlet: 'Testovací médium',
  title: 'Testovací titulek',
  date: '2026-12-01',
  kind: 'Rozhovor',
  url: 'https://medium.example.test/rozhovor',
}
const ITEM: AdminMediaItem = {
  ...REQUEST,
  id: '7',
  status: 'draft',
  published_at: null,
  created_at: '',
  updated_at: '',
}
const PUBLISHED: AdminMediaItem = { ...ITEM, status: 'published' }

const render_detail = () =>
  render(DetailPage, { params: { id: '7' }, data: {}, form: undefined } as never)

async function render_filled_new() {
  const screen = await render(NewPage)
  await screen.getByRole('textbox', { name: 'Odkaz' }).fill(REQUEST.url)
  await screen.getByRole('textbox', { name: 'Název média' }).fill(REQUEST.outlet)
  await screen.getByRole('textbox', { name: 'Titulek' }).fill(REQUEST.title)
  await screen.getByLabelText('Datum vydání').fill(REQUEST.date)
  await screen.getByRole('textbox', { name: 'Druh' }).fill(REQUEST.kind)
  return screen
}

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
})
afterEach(() => {
  toast.clear()
  vi.resetAllMocks()
  vi.restoreAllMocks()
})

describe('list of media items', () => {
  it('shows the title, the medium, the date and the status in the order of the API', async () => {
    vi.mocked(get_media_items).mockResolvedValue({
      data: [PUBLISHED, { ...ITEM, id: '8', title: 'Testovací koncept', date: '2025-03-04' }],
    })
    const screen = await render(Page)
    const row = screen.getByRole('row', { name: /titulek/ }).last()
    await expect.element(row).toHaveTextContent(/Testovací médium\s*1\. 12\. 2026/)
    await expect
      .element(screen.getByRole('link', { name: 'Testovací titulek' }))
      .toHaveAttribute('href', '/media/7')
    await expect
      .element(screen.getByRole('row').nth(2))
      .toHaveTextContent(/Testovací koncept.*4\. 3\. 2025.*Koncept/)
  })

  it('says when it is empty or cannot be loaded', async () => {
    vi.mocked(get_media_items).mockResolvedValueOnce({ data: [] })
    const empty = await render(Page)
    await expect.element(empty.getByText('Zatím tu žádný mediální výstup není.')).toBeVisible()
    await empty.unmount()

    vi.mocked(get_media_items).mockRejectedValue(new ApiError('Internal server error.', 500))
    const failed = await render(Page)
    await expect.element(failed.getByRole('alert')).toHaveTextContent('se nepodařilo načíst')
  })
})

describe('trying the link', () => {
  it('opens only a correct address, in a new panel and without a referrer', async () => {
    const screen = await render(NewPage)
    const url = screen.getByRole('textbox', { name: 'Odkaz' })

    await url.fill('http://medium.example.test/a')
    await expect.element(screen.getByRole('link', { name: /Vyzkoušet/ })).not.toBeInTheDocument()
    await screen.getByRole('button', { name: /Vyzkoušet odkaz/ }).click()
    await expect.element(screen.getByText('Odkaz musí začínat https://.')).toBeVisible()
    await expect.element(url).toHaveFocus()

    await url.fill(REQUEST.url)
    const link = screen.getByRole('link', { name: /Vyzkoušet odkaz/ })
    await expect.element(link).toHaveAttribute('href', REQUEST.url)
    await expect.element(link).toHaveAttribute('target', '_blank')
    await expect.element(link).toHaveAttribute('rel', 'noopener noreferrer')
  })
})

describe('new media item', () => {
  it('says what is missing and starts with the link', async () => {
    const screen = await render(NewPage)
    await screen.getByRole('button', { name: 'Zveřejnit' }).click()
    await expect.element(screen.getByText('Vložte odkaz.')).toBeVisible()
    await expect.element(screen.getByText('Vyplňte druh.')).toBeVisible()
    await expect.element(screen.getByRole('textbox', { name: 'Odkaz' })).toHaveFocus()
    expect(post_media_item).not.toHaveBeenCalled()
  })

  it('is saved and published with one button', async () => {
    vi.mocked(post_media_item).mockResolvedValue({ data: ITEM })
    vi.mocked(publish_media_item).mockResolvedValue({ data: PUBLISHED })
    const screen = await render_filled_new()
    await screen.getByRole('button', { name: 'Zveřejnit' }).click()
    await vi.waitFor(() => expect(goto).toHaveBeenCalledWith('/media/7', { replaceState: true }))
    expect(post_media_item).toHaveBeenCalledExactlyOnceWith(REQUEST)
    expect(publish_media_item).toHaveBeenCalledExactlyOnceWith('7')
  })

  it('is kept as a draft without publishing', async () => {
    vi.mocked(post_media_item).mockResolvedValue({ data: ITEM })
    const screen = await render_filled_new()
    await screen.getByRole('button', { name: 'Uložit jako koncept' }).click()
    await vi.waitFor(() => expect(goto).toHaveBeenCalledOnce())
    expect(publish_media_item).not.toHaveBeenCalled()
  })

  it('is not created twice when only the publishing failed', async () => {
    vi.mocked(post_media_item).mockResolvedValue({ data: ITEM })
    vi.mocked(publish_media_item)
      .mockRejectedValueOnce(new ApiError('Internal server error.', 500))
      .mockResolvedValue({ data: PUBLISHED })
    const screen = await render_filled_new()
    await screen.getByRole('button', { name: 'Zveřejnit' }).click()
    await expect.element(screen.getByRole('alert')).toHaveTextContent('Je uložený jako koncept')
    await screen.getByRole('button', { name: 'Zveřejnit' }).click()
    await vi.waitFor(() => expect(goto).toHaveBeenCalledOnce())
    expect(post_media_item).toHaveBeenCalledOnce()
    expect(put_media_item).not.toHaveBeenCalled()
  })

  it('shows at the field that the link is already in the list', async () => {
    vi.mocked(post_media_item).mockRejectedValue(
      new ApiValidationError('Validation failed.', [
        { field: 'url', message: 'This address is already in the list.' },
      ])
    )
    const screen = await render_filled_new()
    await screen.getByRole('button', { name: 'Zveřejnit' }).click()
    await expect.element(screen.getByText('Tento odkaz už v seznamu je.')).toBeVisible()
    await expect.element(screen.getByRole('textbox', { name: 'Odkaz' })).toHaveFocus()
  })
})

describe('published media item', () => {
  beforeEach(() => {
    vi.mocked(get_media_item).mockResolvedValue({ data: PUBLISHED })
  })

  it('saves its changes and links to the website', async () => {
    vi.mocked(put_media_item).mockResolvedValue({ data: { ...PUBLISHED, kind: 'Reportáž' } })
    const screen = await render_detail()
    await expect
      .element(screen.getByRole('link', { name: /Zobrazit na webu/ }))
      .toHaveAttribute('href', 'https://web.example.test/aktuality')
    const save = screen.getByRole('button', { name: 'Uložit změny' })
    await expect.element(save).toBeDisabled()
    await screen.getByRole('textbox', { name: 'Druh' }).fill('Reportáž')
    await save.click()
    await vi.waitFor(() =>
      expect(put_media_item).toHaveBeenCalledExactlyOnceWith('7', { ...REQUEST, kind: 'Reportáž' })
    )
  })

  it('warns before the last one leaves the website', async () => {
    vi.mocked(get_media_items).mockResolvedValue({ data: [PUBLISHED] })
    vi.mocked(unpublish_media_item).mockResolvedValue({ data: ITEM })
    const screen = await render_detail()
    await screen.getByRole('button', { name: 'Stáhnout z webu' }).click()
    const dialog = screen.getByRole('dialog')
    await expect.element(dialog).toHaveTextContent('zmizí celá část „Mluvíme o tom i jinde“')
    expect(unpublish_media_item).not.toHaveBeenCalled()
    await dialog.getByRole('button', { name: 'Stáhnout z webu' }).click()
    await expect.element(screen.getByRole('button', { name: 'Zveřejnit' })).toHaveFocus()
    expect(unpublish_media_item).toHaveBeenCalledExactlyOnceWith('7')
  })

  it('is deleted only after a confirmation, also when the list cannot be read', async () => {
    vi.mocked(get_media_items).mockRejectedValue(new ApiError('Internal server error.', 500))
    vi.mocked(delete_media_item).mockResolvedValue(undefined)
    const screen = await render_detail()
    const dialog = screen.getByRole('dialog')
    await screen.getByRole('button', { name: 'Smazat' }).click()
    await expect.element(dialog).toHaveTextContent('nepůjde obnovit')
    await dialog.getByRole('button', { name: 'Zrušit' }).click()
    await expect.element(dialog).not.toBeInTheDocument()
    expect(delete_media_item).not.toHaveBeenCalled()

    await screen.getByRole('button', { name: 'Smazat' }).click()
    await dialog.getByRole('button', { name: 'Smazat' }).click()
    await vi.waitFor(() => expect(goto).toHaveBeenCalledWith('/media', { replaceState: true }))
    expect(delete_media_item).toHaveBeenCalledExactlyOnceWith('7')
  })

  it('asks before leaving with unsaved changes', async () => {
    const screen = await render_detail()
    await screen.getByRole('textbox', { name: 'Druh' }).fill('Reportáž')
    const cancel = vi.fn()
    vi.mocked(beforeNavigate).mock.calls[0][0]({
      cancel,
      type: 'link',
      willUnload: false,
      to: { url: new URL('https://admin.example.test/articles') },
    } as never)
    expect(cancel).toHaveBeenCalledOnce()
    await expect.element(screen.getByRole('dialog')).toHaveTextContent('Máte tu neuložené změny')
  })
})

it('says when the item does not exist', async () => {
  vi.mocked(get_media_item).mockRejectedValue(new ApiError('Item not found.', 404))
  const screen = await render_detail()
  await expect.element(screen.getByRole('alert')).toHaveTextContent('nebyl nalezen')
})
