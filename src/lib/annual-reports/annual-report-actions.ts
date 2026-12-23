import { get_session } from '$lib/api/auth'
import type { ConfirmationRequest } from '$lib/confirmation.svelte'
import { ApiError, ApiValidationError } from '$lib/errors'
import { get_common_error_message } from './annual-report-form'

export type AnnualReportAction = 'publish' | 'unpublish' | 'delete'

export const ANNUAL_REPORT_ACTION_LABELS: Record<AnnualReportAction, string> = {
  publish: 'Publikovat',
  unpublish: 'Stáhnout z webu',
  delete: 'Smazat',
}

export const ANNUAL_REPORT_ACTION_PROGRESS: Record<AnnualReportAction, string> = {
  publish: 'Publikování…',
  unpublish: 'Stahování z webu…',
  delete: 'Mazání…',
}

// Without a full stop, so it can open a longer sentence too.
export const ANNUAL_REPORT_ACTION_DONE: Record<AnnualReportAction, string> = {
  publish: 'Zpráva byla publikována',
  unpublish: 'Zpráva byla stažena z webu',
  delete: 'Zpráva byla smazána',
}

export const ANNUAL_REPORT_ACTION_ERROR_TITLES: Record<AnnualReportAction, string> = {
  publish: 'Zprávu se nepodařilo publikovat',
  unpublish: 'Zprávu se nepodařilo stáhnout z webu',
  delete: 'Zprávu se nepodařilo smazat',
}

export const NO_FILE_HINT = 'Publikovat půjde, až nahrajete soubor PDF.'

// Taking a report off the site and deleting it both need an explicit yes. A deleted report and
// its file disappear for good; this admin cannot bring them back.
export function get_annual_report_confirmation(
  action: AnnualReportAction,
  year: number
): ConfirmationRequest | null {
  if (action === 'unpublish') {
    return {
      title: 'Stáhnout zprávu z webu',
      text: `Stáhnout výroční zprávu ${year} z webu? Na stránce Kdo jsme přestane být vidět a její PDF už na webu nepůjde otevřít. Vrátí se mezi koncepty.`,
      confirm_label: ANNUAL_REPORT_ACTION_LABELS.unpublish,
    }
  }
  if (action === 'delete') {
    return {
      title: 'Smazat zprávu',
      text: `Smazat výroční zprávu ${year}? Zpráva i její PDF zmizí z administrace i z webu a nepůjdou obnovit.`,
      confirm_label: ANNUAL_REPORT_ACTION_LABELS.delete,
    }
  }
  return null
}

export function get_annual_report_action_error_message(action: AnnualReportAction, error: unknown) {
  // The only 400 of publishing: the report has no file.
  if (action === 'publish' && error instanceof ApiValidationError) {
    return 'Zpráva nemá soubor PDF. Nahrajte ho a publikujte znovu.'
  }
  if (error instanceof ApiError && error.status === 409) {
    return action === 'publish'
      ? 'Zpráva už je publikovaná. Mohl ji mezitím publikovat někdo jiný.'
      : 'Zpráva už není publikovaná. Mohl ji mezitím stáhnout někdo jiný.'
  }
  return get_common_error_message(error)
}

// Opens the staff PDF link in a new tab. The link works only with a valid session cookie, and the
// access token lives 15 minutes, so a page left open longer would open a tab with an error. The
// tab is opened at once (a later one would be blocked as a pop-up) and sent to the file once the
// session has been checked, which refreshes an expired token. When the session is gone the tab is
// closed, and the admin goes to the login as on any other request.
//
// A middle click or a click with a modifier key is left to the browser, as is a click when
// pop-ups are blocked: the link then opens as it is.
export function open_file_in_new_tab(event: MouseEvent, url: string) {
  if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
    return
  }
  const tab = window.open('about:blank', '_blank')
  if (tab === null) {
    return
  }
  event.preventDefault()
  // The file is on another origin and needs no way back to this page.
  tab.opener = null

  get_session().then(
    () => {
      tab.location.href = url
    },
    (error) => {
      console.error(error)
      if (error instanceof ApiError && error.status === 401) {
        tab.close()
      } else {
        // Any other failure says nothing about the session; the tab shows what the API answers.
        tab.location.href = url
      }
    }
  )
}
