import type { ConfirmationRequest } from '$lib/confirmation.svelte'
import { ApiError, ApiValidationError } from '$lib/errors'
import {
  API_MARKER_MESSAGE,
  get_marker_publish_message,
  has_marker_error,
} from '$lib/translation/translation'
import type { AdminSupportYear } from '../../types/support'
import {
  MIN_SUPPORT_YEAR,
  get_support_common_error,
  get_support_field_errors,
} from './support-messages'

// `maxIntroLength` and `maxYearProjects` in persefona-api.
export const SUPPORT_YEAR_LIMITS = { intro: 1000, projects: 50 } as const

export type SupportYearFormData = { year: number | null; intro: string }

export type SupportYearFormErrors = Partial<Record<keyof SupportYearFormData, string>>

export function to_support_year_form_data(year: AdminSupportYear | null): SupportYearFormData {
  return { year: year?.year ?? null, intro: year?.intro ?? '' }
}

export function validate_support_year_form(
  form: SupportYearFormData,
  max_year: number
): SupportYearFormErrors {
  const errors: SupportYearFormErrors = {}
  const { year } = form
  if (year === null || Number.isNaN(year)) {
    errors.year = 'Vyplňte rok.'
  } else if (!Number.isInteger(year) || year < MIN_SUPPORT_YEAR || year > max_year) {
    errors.year = `Rok musí být celé číslo od ${MIN_SUPPORT_YEAR} do ${max_year}.`
  }
  if ([...form.intro.trim()].length > SUPPORT_YEAR_LIMITS.intro) {
    errors.intro = `Úvod může mít nejvýše ${SUPPORT_YEAR_LIMITS.intro} znaků.`
  }
  return errors
}

export function is_support_year_form_dirty(
  form: SupportYearFormData,
  year: AdminSupportYear | null
) {
  const saved = to_support_year_form_data(year)
  return form.year !== saved.year || form.intro.trim() !== saved.intro
}

const GENERAL_FIELD_ERRORS: Record<string, string> = {
  year: 'Rok se nepodařilo uložit. Zkontrolujte ho a zkuste to znovu.',
  intro: 'Úvod se nepodařilo uložit. Zkontrolujte ho a zkuste to znovu.',
  project_ids: 'Projekty se nepodařilo uložit. Obnovte stránku a zkuste to znovu.',
  projects: 'Rok se nepodařilo zveřejnit. Zkontrolujte jeho projekty.',
}

export function get_support_year_field_errors(error: ApiValidationError, max_year: number) {
  return get_support_field_errors(error, GENERAL_FIELD_ERRORS, max_year)
}

export const SUPPORT_YEAR_NOT_FOUND = 'Rok už neexistuje. Mohl ho mezitím smazat někdo jiný.'

export function get_support_year_error_message(error: unknown) {
  return get_support_common_error(error, SUPPORT_YEAR_NOT_FOUND)
}

export type SupportYearAction = 'publish' | 'unpublish' | 'delete'

export const SUPPORT_YEAR_ACTION_LABELS: Record<SupportYearAction, string> = {
  publish: 'Zveřejnit',
  unpublish: 'Stáhnout z webu',
  delete: 'Smazat',
}

export const SUPPORT_YEAR_ACTION_PROGRESS: Record<SupportYearAction, string> = {
  publish: 'Zveřejňování…',
  unpublish: 'Stahování z webu…',
  delete: 'Mazání…',
}

// Without a full stop, so it can open a longer sentence too.
export const SUPPORT_YEAR_ACTION_DONE: Record<SupportYearAction, string> = {
  publish: 'Rok byl zveřejněn',
  unpublish: 'Rok byl stažen z webu',
  delete: 'Rok byl smazán',
}

export const SUPPORT_YEAR_ACTION_ERROR_TITLES: Record<SupportYearAction, string> = {
  publish: 'Rok se nepodařilo zveřejnit',
  unpublish: 'Rok se nepodařilo stáhnout z webu',
  delete: 'Rok se nepodařilo smazat',
}

export const NO_PROJECTS_HINT = 'Zveřejnit půjde, až do roku přidáte a uložíte aspoň jeden projekt.'

// The API keeps a published year that lost its last project, but the website leaves it out.
export const HIDDEN_YEAR_WARNING = {
  title: 'Rok na webu není vidět',
  text: 'Rok je zveřejněný, ale nemá žádný projekt, a web takový rok nezobrazí. Přidejte do něj projekt, nebo ho stáhněte z webu.',
}

export function is_hidden_on_web(year: AdminSupportYear) {
  return year.status === 'published' && year.projects.length === 0
}

export function get_support_year_confirmation(
  action: SupportYearAction,
  year: number
): ConfirmationRequest | null {
  if (action === 'unpublish') {
    return {
      title: 'Stáhnout rok z webu',
      text: `Stáhnout rok ${year} z webu? Jeho záložka i projekty zmizí ze stránky Kdo jsme. Rok se vrátí mezi koncepty a projekty zůstanou uložené.`,
      confirm_label: SUPPORT_YEAR_ACTION_LABELS.unpublish,
    }
  }
  if (action === 'delete') {
    return {
      title: 'Smazat rok',
      text: `Smazat rok ${year}? Zmizí z administrace i z webu a nepůjde obnovit. Projekty zůstanou v seznamu projektů.`,
      confirm_label: SUPPORT_YEAR_ACTION_LABELS.delete,
    }
  }
  return null
}

// Removing is saved only with „Uložit projekty“, so the question says so. Taking the last project
// out of a published year hides the year on the website.
export function get_remove_project_confirmation(
  title: string,
  year: number,
  is_last_on_web: boolean
): ConfirmationRequest {
  const hidden = is_last_on_web
    ? ' Je to poslední projekt zveřejněného roku, takže rok pak na webu nebude vidět.'
    : ''
  return {
    title: 'Odebrat projekt z roku',
    text: `Odebrat projekt ${title} z roku ${year}? Projekt zůstane v seznamu projektů.${hidden} Změna se uloží tlačítkem Uložit projekty.`,
    confirm_label: 'Odebrat z roku',
  }
}

const MARKED_PROJECT_FIELDS: Record<string, string> = {
  title: 'název',
  perex: 'popis',
  funder_name: 'jméno poskytovatele',
  funder_logo_alt: 'text loga poskytovatele',
}

// The working texts that keep a year off the website, by name: most of them are not on the page of
// the year but in its projects and their funders (`projects[1].perex`).
function get_marked_texts(error: ApiValidationError, projects: { title: string }[]) {
  const places: string[] = []
  const by_project: Record<number, string[]> = {}
  for (const { field, message } of error.errors) {
    const match = /^projects\[(\d+)\]\.(\w+)$/.exec(field)
    if (message !== API_MARKER_MESSAGE) {
      continue
    }
    if (match) {
      const names = (by_project[Number(match[1])] ??= [])
      names.push(MARKED_PROJECT_FIELDS[match[2]] ?? 'text')
    } else if (field === 'intro') {
      places.push('úvod roku')
    }
  }
  for (const [index, names] of Object.entries(by_project)) {
    const title = projects[Number(index)]?.title
    places.push(`${title ? `projekt ${title}` : 'projekt'} (${names.join(', ')})`)
  }
  return places.join('; ')
}

// `projects` are the saved projects of the year, in their order.
export function get_support_year_action_error_message(
  action: SupportYearAction,
  error: unknown,
  projects: { title: string }[] = []
) {
  if (action === 'publish' && error instanceof ApiValidationError) {
    if (has_marker_error(error)) {
      return `${get_marker_publish_message('Rok')} Kde je: ${get_marked_texts(error, projects)}.`
    }
    return 'Rok nemá žádný uložený projekt. Přidejte projekt, uložte projekty a zveřejněte znovu.'
  }
  if (error instanceof ApiError && error.status === 409) {
    return action === 'publish'
      ? 'Rok už je zveřejněný. Mohl ho mezitím zveřejnit někdo jiný.'
      : 'Rok už není zveřejněný. Mohl ho mezitím stáhnout někdo jiný.'
  }
  return get_support_year_error_message(error)
}
