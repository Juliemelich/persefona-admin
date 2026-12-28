import { afterEach, describe, expect, it, vi } from 'vitest'
import { render } from 'vitest-browser-svelte'
import { beforeNavigate, goto } from '$app/navigation'
import {
  delete_service,
  get_service,
  get_services,
  post_service,
  publish_service,
  publish_service_translation,
  put_service,
  put_service_translation,
  unpublish_service,
} from '$lib/api/services'
import { ApiError, ApiValidationError } from '$lib/errors'
import { toast } from '$lib/toast.svelte'
import '../../../app.css'
import type { AdminService } from '../../../types/service'
import NewPage from '../new/+page.svelte'
import Page from './+page.svelte'

vi.mock('$lib/api/services', () => ({
  get_service: vi.fn(),
  get_services: vi.fn(),
  post_service: vi.fn(),
  put_service: vi.fn(),
  publish_service: vi.fn(),
  unpublish_service: vi.fn(),
  delete_service: vi.fn(),
  put_service_translation: vi.fn(),
  publish_service_translation: vi.fn(),
  unpublish_service_translation: vi.fn(),
  delete_service_translation: vi.fn(),
}))
vi.mock('$app/navigation', () => ({
  beforeNavigate: vi.fn(),
  goto: vi.fn().mockResolvedValue(undefined),
}))
vi.mock('$env/dynamic/public', () => ({
  env: { PUBLIC_WEB_BASE_URL: 'https://web.example.test/' },
}))

const TIMES = { published_at: null, created_at: '2026-12-01T10:00:00Z', updated_at: null }
const NO_TEXTS = { title: '', eyebrow: '', description: '', tags: [], detail_html: '' }

function make_service(
  overrides: Partial<AdminService> = {},
  en: Partial<AdminService['translations']['en']> = {}
): AdminService {
  return {
    id: '7',
    author_id: 1,
    status: 'draft',
    position: 0,
    group: 'violence',
    title: 'Poradenství',
    eyebrow: '',
    description: 'Popis služby.',
    tags: ['anonymně'],
    // The API stores no paragraph in a list item, unlike the editor.
    detail_html: '<ul><li>Bod</li></ul>',
    published_at: null,
    created_at: '2026-12-01T10:00:00Z',
    updated_at: '2026-12-01T10:00:00Z',
    ...overrides,
    translations: { en: { status: 'missing', is_outdated: false, ...NO_TEXTS, ...TIMES, ...en } },
  }
}

const toast_texts = () => toast.items.map(({ text }) => text)

async function render_page(service = make_service()) {
  vi.mocked(get_service).mockResolvedValue({ data: service })
  const screen = await render(Page, { params: { id: '7' } } as never)
  await expect.element(screen.getByLabelText('Název', { exact: true })).toBeVisible()
  return screen
}

afterEach(() => {
  toast.clear()
  vi.resetAllMocks()
  vi.mocked(goto).mockResolvedValue(undefined)
  vi.restoreAllMocks()
})

describe('new service', () => {
  it('asks for the tab and the texts of the card before it is published', async () => {
    const screen = await render(NewPage)
    await expect.element(screen.getByRole('tab')).not.toBeInTheDocument()
    await screen.getByRole('button', { name: 'Zveřejnit' }).click()
    await expect.element(screen.getByText('Vyberte záložku.')).toBeVisible()
    await expect.element(screen.getByText('Vyplňte název.')).toBeVisible()
    await expect.element(screen.getByText('Na web patří i popis. Vyplňte ho.')).toBeVisible()
    await expect.element(screen.getByRole('radio').first()).toHaveFocus()
    expect(post_service).not.toHaveBeenCalled()
  })

  it('is saved and published by one button and opens on its own address', async () => {
    vi.mocked(post_service).mockResolvedValue({ data: make_service({ group: 'anger' }) })
    vi.mocked(publish_service).mockResolvedValue({ data: make_service({ status: 'published' }) })
    const screen = await render(NewPage)
    await screen.getByRole('radio', { name: 'Nezvládám vztek v blízkých vztazích' }).click()
    await screen.getByLabelText('Název', { exact: true }).fill(' Poradenství ')
    await screen.getByLabelText('Popis', { exact: true }).fill('Popis služby.')
    await screen.getByRole('button', { name: 'Přidat štítek' }).click()
    await screen.getByLabelText('Štítky (nepovinné), položka 1').fill('anonymně')
    await screen.getByRole('button', { name: 'Zveřejnit' }).click()

    await vi.waitFor(() => expect(goto).toHaveBeenCalledWith('/services/7', { replaceState: true }))
    expect(post_service).toHaveBeenCalledExactlyOnceWith({
      group: 'anger',
      title: 'Poradenství',
      eyebrow: '',
      description: 'Popis služby.',
      tags: ['anonymně'],
      detail_html: '',
    })
    expect(publish_service).toHaveBeenCalledExactlyOnceWith('7')
    expect(toast_texts()).toEqual(['Služba je na webu.'])
  })

  it('is not created twice when only publishing failed', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.mocked(post_service).mockResolvedValue({ data: make_service() })
    vi.mocked(publish_service).mockRejectedValueOnce(new ApiError('Internal server error.', 500))
    vi.mocked(publish_service).mockResolvedValue({ data: make_service({ status: 'published' }) })
    const screen = await render(NewPage)
    await screen.getByRole('radio').first().click()
    await screen.getByLabelText('Název', { exact: true }).fill('Poradenství')
    await screen.getByLabelText('Popis', { exact: true }).fill('Popis služby.')
    const publish = screen.getByRole('button', { name: 'Zveřejnit' })
    await publish.click()
    await expect
      .element(screen.getByRole('alert'))
      .toHaveTextContent('Texty jsou uložené jako koncept')
    await publish.click()
    await vi.waitFor(() => expect(goto).toHaveBeenCalled())
    expect(post_service).toHaveBeenCalledOnce()
  })
})

describe('Czech service', () => {
  it('opens without a change and warns before it moves to the other tab', async () => {
    const screen = await render_page(make_service({ status: 'published' }))
    const save = screen.getByRole('button', { name: 'Uložit změny' })
    await expect.element(save).toBeDisabled()
    await expect
      .element(screen.getByRole('link', { name: /Zobrazit na webu/ }))
      .toHaveAttribute('href', 'https://web.example.test/jak-pomahame')

    await screen.getByRole('radio', { name: 'Nezvládám vztek v blízkých vztazích' }).click()
    await expect.element(screen.getByText(/na webu hned přesune na konec záložky/)).toBeVisible()
    vi.mocked(put_service).mockResolvedValue({
      data: make_service({ status: 'published', group: 'anger' }),
    })
    await save.click()
    await expect.element(screen.getByText(/na webu hned přesune/)).not.toBeInTheDocument()
    expect(put_service).toHaveBeenCalledWith('7', expect.objectContaining({ group: 'anger' }))
    await expect.element(save).toBeDisabled()
  })

  it('shows a refusal of the API in Czech at its field and keeps the texts', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.mocked(put_service).mockRejectedValue(
      new ApiValidationError('Validation failed.', [
        { field: 'title', message: 'Another service of this group has the same title.' },
      ])
    )
    const screen = await render_page()
    const title = screen.getByLabelText('Název', { exact: true })
    await title.fill('Právní pomoc')
    await screen.getByRole('button', { name: 'Uložit jako koncept' }).click()
    await expect.element(screen.getByText(/už je služba se stejným názvem/)).toBeVisible()
    await expect.element(title).toHaveFocus()
    await expect.element(title).toHaveValue('Právní pomoc')
  })

  it('refuses to publish the working text', async () => {
    const screen = await render_page(make_service({ description: '[PRACOVNÍ TEXT] Popis.' }))
    await screen.getByRole('button', { name: 'Zveřejnit' }).click()
    await expect.element(screen.getByText(/smažte značku \[PRACOVNÍ TEXT\]/)).toBeVisible()
    expect(publish_service).not.toHaveBeenCalled()
  })

  it('says that the tab stays empty before the last service is taken down', async () => {
    const published = make_service({ status: 'published' })
    vi.mocked(get_services).mockResolvedValue({ data: [published] })
    vi.mocked(unpublish_service).mockResolvedValue({ data: make_service() })
    const screen = await render_page(published)
    await screen.getByLabelText('Název', { exact: true }).fill('Rozepsaný název')
    await screen.getByRole('button', { name: 'Stáhnout z webu' }).click()
    const dialog = screen.getByRole('dialog')
    await expect.element(dialog).toHaveTextContent('nezůstane žádná služba')
    await dialog.getByRole('button', { name: 'Stáhnout z webu' }).click()

    await expect.element(screen.getByRole('button', { name: 'Zveřejnit' })).toHaveFocus()
    // Taking the service down saves nothing and throws nothing away.
    await expect
      .element(screen.getByLabelText('Název', { exact: true }))
      .toHaveValue('Rozepsaný název')
    expect(put_service).not.toHaveBeenCalled()
  })

  it('is deleted after a question and the list opens', async () => {
    vi.mocked(delete_service).mockResolvedValue(undefined)
    const screen = await render_page()
    await screen.getByRole('button', { name: 'Smazat' }).click()
    expect(delete_service).not.toHaveBeenCalled()
    await screen.getByRole('dialog').getByRole('button', { name: 'Smazat' }).click()
    await vi.waitFor(() => expect(goto).toHaveBeenCalledWith('/services'))
    expect(delete_service).toHaveBeenCalledExactlyOnceWith('7')
  })
})

describe('English translation', () => {
  it('is saved and published by one button and leaves unsaved Czech edits alone', async () => {
    const en = { title: 'Counselling', description: 'About it.', status: 'draft' as const }
    vi.mocked(put_service_translation).mockResolvedValue({ data: make_service({}, en) })
    vi.mocked(publish_service_translation).mockResolvedValue({
      data: make_service({}, { ...en, status: 'published' }),
    })
    const screen = await render_page()
    await screen.getByLabelText('Název', { exact: true }).fill('Rozepsaný název')
    await screen.getByRole('tab', { name: /English/ }).click()
    await expect
      .element(screen.getByRole('group', { name: 'Český originál: Název' }))
      .toHaveTextContent('Poradenství')
    await expect.element(screen.getByText('V záložce Česky máte neuložené změny.')).toBeVisible()
    // Czech has no note, so there is nothing to translate.
    await expect.element(screen.getByLabelText('Anglická poznámka')).not.toBeInTheDocument()
    await expect.element(screen.getByRole('button', { name: 'Uložit jako koncept' })).toBeDisabled()

    await screen.getByLabelText('Anglický název').fill('Counselling')
    await screen.getByLabelText('Anglický popis').fill('About it.')
    await screen.getByRole('button', { name: 'Zveřejnit' }).click()

    await expect
      .element(screen.getByRole('button', { name: 'Stáhnout překlad z webu' }))
      .toHaveFocus()
    expect(put_service_translation).toHaveBeenCalledWith('7', {
      title: 'Counselling',
      eyebrow: '',
      description: 'About it.',
      tags: [],
      detail_html: '',
    })
    await expect.element(screen.getByText(/až zveřejníte i českou službu/)).toBeVisible()
    await screen.getByRole('tab', { name: /Česky/ }).click()
    await expect
      .element(screen.getByLabelText('Název', { exact: true }))
      .toHaveValue('Rozepsaný název')
  })

  it('is confirmed by saving it unchanged after the Czech text changed', async () => {
    const en = { title: 'Counselling', description: 'About it.', status: 'published' as const }
    vi.mocked(put_service_translation).mockResolvedValue({ data: make_service({}, en) })
    const screen = await render_page(make_service({}, { ...en, is_outdated: true }))
    await screen.getByRole('tab', { name: /English/ }).click()
    const warning = screen.getByText('Český text se změnil, zkontrolujte překlad.')
    await expect.element(warning).toBeVisible()
    await screen.getByRole('button', { name: 'Uložit změny' }).click()
    await expect.element(warning).not.toBeInTheDocument()
  })
})

describe('leaving with unsaved changes', () => {
  function leave() {
    const cancel = vi.fn()
    const guard = vi.mocked(beforeNavigate).mock.calls.at(-1)![0]
    guard({
      type: 'link',
      willUnload: false,
      to: { url: new URL('https://admin.example.test/courses') },
      cancel,
    } as never)
    return cancel
  }

  it('asks first and leaves only after a yes', async () => {
    const screen = await render_page()
    expect(leave()).not.toHaveBeenCalled()

    await screen.getByLabelText('Název', { exact: true }).fill('Jiný název')
    expect(leave()).toHaveBeenCalled()
    const dialog = screen.getByRole('dialog')
    await dialog.getByRole('button', { name: 'Zrušit' }).click()
    expect(goto).not.toHaveBeenCalled()

    leave()
    await dialog.getByRole('button', { name: 'Odejít bez uložení' }).click()
    await vi.waitFor(() =>
      expect(goto).toHaveBeenCalledWith(new URL('https://admin.example.test/courses'))
    )
  })
})
