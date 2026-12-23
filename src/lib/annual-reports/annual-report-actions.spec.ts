import { afterEach, describe, expect, it, vi } from 'vitest'
import { get_session } from '$lib/api/auth'
import { ApiError, ApiValidationError } from '$lib/errors'
import {
  get_annual_report_action_error_message,
  get_annual_report_confirmation,
  open_file_in_new_tab,
} from './annual-report-actions'

vi.mock('$lib/api/auth', () => ({ get_session: vi.fn() }))

const FILE_URL = 'https://api.example.test/v1/admin/annual-reports/7/file'

function make_click(overrides: Partial<MouseEvent> = {}) {
  return { button: 0, preventDefault: vi.fn(), ...overrides } as unknown as MouseEvent
}

function stub_window_open(tab: object | null) {
  const open = vi.fn().mockReturnValue(tab)
  vi.stubGlobal('window', { open })
  return open
}

afterEach(() => {
  vi.unstubAllGlobals()
  vi.mocked(get_session).mockReset()
  vi.restoreAllMocks()
})

describe('get_annual_report_confirmation', () => {
  it('asks before taking a report off the site and before deleting it', () => {
    expect(get_annual_report_confirmation('unpublish', 2024)?.text).toContain(
      'Stáhnout výroční zprávu 2024 z webu?'
    )
    expect(get_annual_report_confirmation('delete', 2024)?.text).toContain('nepůjdou obnovit')
  })

  it('publishes without a question', () => {
    expect(get_annual_report_confirmation('publish', 2024)).toBeNull()
  })
})

describe('get_annual_report_action_error_message', () => {
  it('asks for the file when publishing is refused', () => {
    const error = new ApiValidationError('Validation failed.', [
      { field: 'file', message: 'Upload the PDF before publishing.' },
    ])
    expect(get_annual_report_action_error_message('publish', error)).toBe(
      'Zpráva nemá soubor PDF. Nahrajte ho a publikujte znovu.'
    )
  })

  it('explains a state changed meanwhile', () => {
    const error = new ApiError('Annual report is not published.', 409)
    expect(get_annual_report_action_error_message('unpublish', error)).toContain(
      'už není publikovaná'
    )
  })

  it('explains a report deleted meanwhile', () => {
    expect(
      get_annual_report_action_error_message('delete', new ApiError('Not found.', 404))
    ).toContain('už neexistuje')
  })
})

describe('open_file_in_new_tab', () => {
  it('opens the tab at once and sends it to the file once the session is checked', async () => {
    vi.mocked(get_session).mockResolvedValue({ data: {} as never })
    const tab = { opener: {}, location: { href: 'about:blank' }, close: vi.fn() }
    const open = stub_window_open(tab)
    const event = make_click()

    open_file_in_new_tab(event, FILE_URL)

    expect(open).toHaveBeenCalledWith('about:blank', '_blank')
    expect(event.preventDefault).toHaveBeenCalled()
    expect(tab.opener).toBeNull()
    await vi.waitFor(() => expect(tab.location.href).toBe(FILE_URL))
  })

  it('closes the tab when the session is gone', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.mocked(get_session).mockRejectedValue(new ApiError('Unauthorized.', 401))
    const tab = { opener: {}, location: { href: 'about:blank' }, close: vi.fn() }
    stub_window_open(tab)

    open_file_in_new_tab(make_click(), FILE_URL)

    await vi.waitFor(() => expect(tab.close).toHaveBeenCalled())
    expect(tab.location.href).toBe('about:blank')
  })

  it('still opens the file when the check fails for another reason', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.mocked(get_session).mockRejectedValue(new TypeError('Failed to fetch'))
    const tab = { opener: {}, location: { href: 'about:blank' }, close: vi.fn() }
    stub_window_open(tab)

    open_file_in_new_tab(make_click(), FILE_URL)

    await vi.waitFor(() => expect(tab.location.href).toBe(FILE_URL))
  })

  it('leaves modifier clicks and blocked pop-ups to the link itself', () => {
    const open = stub_window_open(null)
    const ctrl_click = make_click({ ctrlKey: true })
    open_file_in_new_tab(ctrl_click, FILE_URL)
    expect(open).not.toHaveBeenCalled()
    expect(ctrl_click.preventDefault).not.toHaveBeenCalled()

    const click = make_click()
    open_file_in_new_tab(click, FILE_URL)
    expect(open).toHaveBeenCalled()
    expect(click.preventDefault).not.toHaveBeenCalled()
    expect(get_session).not.toHaveBeenCalled()
  })
})
