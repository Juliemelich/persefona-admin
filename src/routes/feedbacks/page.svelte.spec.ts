import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { render } from 'vitest-browser-svelte'
import { goto } from '$app/navigation'
import {
  delete_feedback,
  get_feedback,
  get_feedbacks,
  post_feedback,
  publish_feedback,
  put_feedback,
  put_feedback_order,
  unpublish_feedback,
} from '$lib/api/feedbacks'
import { ApiError, ApiValidationError } from '$lib/errors'
import { toast } from '$lib/toast.svelte'
import '../../app.css'
import type { AdminCourseFeedback } from '../../types/education'
import Page from './+page.svelte'
import DetailPage from './[id]/+page.svelte'
import NewPage from './new/+page.svelte'
import OrderPage from './order/+page.svelte'

vi.mock('$env/dynamic/public', () => ({ env: {} }))
vi.mock('$lib/api/feedbacks', () => ({
  delete_feedback: vi.fn(),
  get_feedback: vi.fn(),
  get_feedbacks: vi.fn(),
  post_feedback: vi.fn(),
  publish_feedback: vi.fn(),
  put_feedback: vi.fn(),
  put_feedback_order: vi.fn(),
  unpublish_feedback: vi.fn(),
}))
vi.mock('$app/navigation', () => ({ beforeNavigate: vi.fn(), goto: vi.fn() }))
vi.mock('$app/paths', () => ({
  resolve: (path: string, params?: { id: string }) => path.replace('[id]', params?.id ?? ''),
}))

const FEEDBACK: AdminCourseFeedback = {
  id: '7',
  status: 'draft',
  is_on_website: false,
  position: 0,
  quote: 'Testovací záznam, není to citace',
  signature: 'testovací podpis',
  course: 'Testovací kurz',
  consent_given_on: '2026-12-01',
  consent_form: 'paper',
  consent_confirmed: true,
  published_at: null,
  created_at: '',
  updated_at: '',
}
const PUBLISHED: AdminCourseFeedback = { ...FEEDBACK, status: 'published', is_on_website: true }
const REQUEST = {
  quote: FEEDBACK.quote,
  signature: FEEDBACK.signature,
  course: FEEDBACK.course,
  consent_given_on: FEEDBACK.consent_given_on,
  consent_form: FEEDBACK.consent_form,
  confirm_consent: true,
}

const render_detail = () =>
  render(DetailPage, { params: { id: '7' }, data: {}, form: undefined } as never)

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
})
afterEach(() => {
  toast.clear()
  vi.resetAllMocks()
  vi.restoreAllMocks()
})

describe('list of feedbacks', () => {
  it('marks a published feedback that does not fit', async () => {
    vi.mocked(get_feedbacks).mockResolvedValue({
      data: [
        PUBLISHED,
        { ...PUBLISHED, id: '8', quote: 'Testovací záznam 8', is_on_website: false },
      ],
    })
    const screen = await render(Page)
    await expect
      .element(screen.getByRole('row', { name: /záznam 8/ }))
      .toHaveTextContent('Na web se nevejde')
    await expect
      .element(screen.getByRole('row', { name: /není to citace/ }))
      .not.toHaveTextContent('nevejde')
  })

  it('says when it cannot be loaded', async () => {
    vi.mocked(get_feedbacks).mockRejectedValue(new ApiError('Internal server error.', 500))
    const screen = await render(Page)
    await expect.element(screen.getByRole('alert')).toHaveTextContent('se nepodařilo načíst')
  })
})

describe('new feedback', () => {
  it('is not published without the consent and says what is missing', async () => {
    const screen = await render(NewPage)
    await screen.getByRole('textbox', { name: 'Citace' }).fill(FEEDBACK.quote)
    await screen.getByRole('button', { name: 'Zveřejnit' }).click()
    await expect.element(screen.getByText('Vyplňte datum souhlasu.')).toBeVisible()
    await expect.element(screen.getByText(/Bez písemného souhlasu/)).toBeVisible()
    await expect.element(screen.getByRole('textbox', { name: 'Podpis' })).toHaveFocus()
    expect(post_feedback).not.toHaveBeenCalled()
  })

  it('is saved and published with one button', async () => {
    vi.mocked(post_feedback).mockResolvedValue({ data: FEEDBACK })
    vi.mocked(publish_feedback).mockResolvedValue({ data: PUBLISHED })
    const screen = await render(NewPage)
    await screen.getByRole('textbox', { name: 'Citace' }).fill(FEEDBACK.quote)
    await screen.getByRole('textbox', { name: 'Podpis' }).fill(FEEDBACK.signature)
    await screen.getByRole('textbox', { name: 'Kurz' }).fill(FEEDBACK.course)
    await screen.getByLabelText('Datum souhlasu').fill('2026-12-01')
    await screen.getByLabelText('Papír s podpisem').click()
    await screen.getByLabelText(/Máme písemný souhlas/).click()
    await screen.getByRole('button', { name: 'Zveřejnit' }).click()
    await vi.waitFor(() =>
      expect(goto).toHaveBeenCalledWith('/feedbacks/7', { replaceState: true })
    )
    expect(post_feedback).toHaveBeenCalledExactlyOnceWith(REQUEST)
    expect(publish_feedback).toHaveBeenCalledExactlyOnceWith('7')
  })
})

describe('consent', () => {
  it('has to be confirmed again after a change of the text', async () => {
    vi.mocked(get_feedback).mockResolvedValue({ data: PUBLISHED })
    vi.mocked(put_feedback).mockResolvedValue({ data: { ...PUBLISHED, quote: 'Testovací 2' } })
    const screen = await render_detail()
    const confirmed = screen.getByLabelText(/Máme písemný souhlas/)
    await expect.element(confirmed).toBeChecked()

    await screen.getByRole('textbox', { name: 'Citace' }).fill('Testovací 2')
    await expect.element(confirmed).not.toBeChecked()
    await expect.element(screen.getByText(/potvrzení souhlasu se proto zrušilo/)).toBeVisible()
    await screen.getByRole('button', { name: 'Uložit změny' }).click()
    await expect.element(confirmed).toHaveFocus()
    expect(put_feedback).not.toHaveBeenCalled()

    await confirmed.click()
    await screen.getByRole('button', { name: 'Uložit změny' }).click()
    await vi.waitFor(() =>
      expect(put_feedback).toHaveBeenCalledExactlyOnceWith('7', {
        ...REQUEST,
        quote: 'Testovací 2',
      })
    )
  })

  it('is not confirmed again by a change of its date', async () => {
    vi.mocked(get_feedback).mockResolvedValue({ data: PUBLISHED })
    vi.mocked(put_feedback).mockResolvedValue({
      data: { ...PUBLISHED, consent_given_on: '2026-12-02' },
    })
    const screen = await render_detail()
    await screen.getByLabelText('Datum souhlasu').fill('2026-12-02')
    await screen.getByRole('button', { name: 'Uložit změny' }).click()
    await vi.waitFor(() => expect(put_feedback).toHaveBeenCalledOnce())
    const request = vi.mocked(put_feedback).mock.calls[0][1]
    expect(request.consent_given_on).toBe('2026-12-02')
    expect(request).not.toHaveProperty('confirm_consent')
  })

  it('shows at the checkbox why the API refused a changed text', async () => {
    vi.mocked(get_feedback).mockResolvedValue({ data: PUBLISHED })
    vi.mocked(put_feedback).mockRejectedValue(
      new ApiValidationError('Validation failed.', [
        {
          field: 'consent_confirmed',
          message: 'The text changed. Confirm the written consent to the new wording.',
        },
      ])
    )
    const screen = await render_detail()
    await screen.getByLabelText('Datum souhlasu').fill('2026-12-02')
    await screen.getByRole('button', { name: 'Uložit změny' }).click()
    await expect.element(screen.getByText(/platí i pro nové znění, jinak/)).toBeVisible()
    const confirmed = screen.getByLabelText(/Máme písemný souhlas/)
    await expect.element(confirmed).toHaveFocus()
    await expect.element(confirmed).not.toBeChecked()
  })

  it('is withdrawn with one confirmed step that deletes the feedback', async () => {
    vi.mocked(get_feedback).mockResolvedValue({ data: PUBLISHED })
    vi.mocked(delete_feedback).mockResolvedValue(undefined)
    const screen = await render_detail()
    const withdraw = screen.getByRole('button', { name: 'Odvolat souhlas a smazat' })
    const dialog = screen.getByRole('dialog')

    await withdraw.click()
    await expect.element(dialog).toHaveTextContent('nepůjdou obnovit')
    await dialog.getByRole('button', { name: 'Zrušit' }).click()
    await expect.element(dialog).not.toBeInTheDocument()
    expect(delete_feedback).not.toHaveBeenCalled()

    await withdraw.click()
    await dialog.getByRole('button', { name: 'Odvolat souhlas a smazat' }).click()
    await vi.waitFor(() => expect(goto).toHaveBeenCalledWith('/feedbacks', { replaceState: true }))
    expect(delete_feedback).toHaveBeenCalledExactlyOnceWith('7')
    expect(unpublish_feedback).not.toHaveBeenCalled()
  })

  it('stays when the feedback cannot be deleted', async () => {
    vi.mocked(get_feedback).mockResolvedValue({ data: PUBLISHED })
    vi.mocked(delete_feedback).mockRejectedValue(new ApiError('Internal server error.', 500))
    const screen = await render_detail()
    await screen.getByRole('button', { name: 'Odvolat souhlas a smazat' }).click()
    await screen
      .getByRole('dialog')
      .getByRole('button', { name: 'Odvolat souhlas a smazat' })
      .click()
    await expect
      .element(screen.getByRole('alert'))
      .toHaveTextContent('Zpětnou vazbu se nepodařilo smazat')
    expect(goto).not.toHaveBeenCalled()
  })
})

describe('title of the page', () => {
  it('never holds the quote, because it stays in the history of the browser', async () => {
    vi.mocked(get_feedback).mockResolvedValue({ data: PUBLISHED })
    const screen = await render_detail()
    await expect.element(screen.getByRole('heading', { level: 1 })).toHaveTextContent('č. 7')
    expect(document.title).toBe('Zpětná vazba č. 7 | Persefona administrace')
  })
})

describe('order of feedbacks', () => {
  it('shows what moves off the website and keeps a feedback added meanwhile', async () => {
    const feedbacks = Array.from({ length: 7 }, (_, index) => ({
      ...PUBLISHED,
      id: `${index + 1}`,
      quote: `Testovací záznam ${index + 1}`,
      is_on_website: index < 6,
    }))
    const added = { ...FEEDBACK, id: '9', quote: 'Testovací záznam 9' }
    vi.mocked(get_feedbacks).mockResolvedValue({ data: feedbacks })
    vi.mocked(put_feedback_order).mockResolvedValue({ data: [...feedbacks, added] })
    const screen = await render(OrderPage)
    const last = screen.getByRole('listitem').filter({ hasText: 'záznam 7' })
    await expect.element(last).toHaveTextContent('Na web se nevejde')
    await screen.getByRole('button', { name: 'Posunout nahoru: Testovací záznam 7' }).click()
    await expect.element(last).toHaveTextContent('Na webu')

    vi.mocked(get_feedbacks).mockResolvedValue({ data: [...feedbacks, added] })
    await screen.getByRole('button', { name: 'Uložit pořadí' }).click()
    await vi.waitFor(() =>
      expect(put_feedback_order).toHaveBeenCalledExactlyOnceWith([
        ...['1', '2', '3', '4', '5', '7', '6'],
        '9',
      ])
    )
  })
})
