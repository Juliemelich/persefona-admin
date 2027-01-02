import type { ConfirmationRequest } from '$lib/confirmation.svelte'
import { ApiError, ApiValidationError } from '$lib/errors'
import { get_marker_publish_message, has_marker_error } from '$lib/translation/translation'

export type CourseAction = 'publish' | 'unpublish' | 'delete'

export const COURSE_ACTION_LABELS: Record<CourseAction, string> = {
  publish: 'Zveřejnit',
  unpublish: 'Stáhnout z webu',
  delete: 'Smazat',
}

export const COURSE_ACTION_PROGRESS: Record<CourseAction, string> = {
  publish: 'Zveřejňování…',
  unpublish: 'Stahování z webu…',
  delete: 'Mazání…',
}

// Without a full stop, so it can open a longer sentence too.
export const COURSE_ACTION_DONE: Record<CourseAction, string> = {
  publish: 'Kurz byl zveřejněn',
  unpublish: 'Kurz byl stažen z webu',
  delete: 'Kurz byl smazán',
}

export const COURSE_ACTION_ERROR_TITLES: Record<CourseAction, string> = {
  publish: 'Kurz se nepodařilo zveřejnit',
  unpublish: 'Kurz se nepodařilo stáhnout z webu',
  delete: 'Kurz se nepodařilo smazat',
}

// Taking a course off the site and deleting it both need an explicit yes. A deleted course
// disappears from every list here, so this admin cannot bring it back.
export function get_course_confirmation(
  action: CourseAction,
  title: string
): ConfirmationRequest | null {
  if (action === 'unpublish') {
    return {
      title: 'Stáhnout kurz z webu',
      text: `Stáhnout kurz „${title}“ z webu? Na webu přestane být vidět a vrátí se mezi koncepty.`,
      confirm_label: COURSE_ACTION_LABELS.unpublish,
    }
  }
  if (action === 'delete') {
    return {
      title: 'Smazat kurz',
      text: `Smazat kurz „${title}“? Smazaný kurz zmizí z administrace i z webu a nepůjde obnovit.`,
      confirm_label: COURSE_ACTION_LABELS.delete,
    }
  }
  return null
}

const COMMON_ERRORS = {
  not_found: 'Kurz už neexistuje. Mohl ho mezitím smazat někdo jiný.',
  session: 'Přihlášení vypršelo. Přihlaste se prosím znovu.',
  network: 'Zkontrolujte připojení k internetu a zkuste to znovu.',
  other: 'Zkuste to prosím znovu. Pokud se chyba opakuje, kontaktujte správce.',
}

function get_common_error_message(error: unknown) {
  if (error instanceof ApiError && error.status === 404) {
    return COMMON_ERRORS.not_found
  }
  if (error instanceof ApiError && error.status === 401) {
    return COMMON_ERRORS.session
  }
  if (error instanceof TypeError) {
    return COMMON_ERRORS.network
  }
  return COMMON_ERRORS.other
}

export function get_course_action_error_message(action: CourseAction, error: unknown) {
  if (action === 'publish' && error instanceof ApiValidationError) {
    if (has_marker_error(error)) {
      return get_marker_publish_message('Kurz')
    }
    return 'Kurzu chybí povinný obsah. Doplňte zvýrazněná pole a zkuste to znovu.'
  }
  if (error instanceof ApiError && error.status === 409) {
    return action === 'publish'
      ? 'Kurz už je zveřejněný. Mohl ho mezitím zveřejnit někdo jiný.'
      : 'Kurz už není zveřejněný. Mohl ho mezitím stáhnout někdo jiný.'
  }
  return get_common_error_message(error)
}

export function get_course_save_error_message(error: unknown) {
  if (error instanceof ApiValidationError) {
    return 'Server odmítl některé údaje. Opravte zvýrazněná pole a uložte znovu.'
  }
  if (error instanceof ApiError && error.status === 409) {
    return 'Z názvu se nepodařilo vytvořit jedinečnou adresu. Zkuste kurz uložit znovu.'
  }
  return get_common_error_message(error)
}

// A 400 means the list sent was not every course once, a 409 that a course was added or deleted
// meanwhile. Either way the list shown here is out of date.
export function get_order_error_message(error: unknown) {
  if (error instanceof ApiValidationError || (error instanceof ApiError && error.status === 409)) {
    return 'Seznam kurzů se mezitím změnil. Načetli jsme ho znovu, upravte prosím pořadí ještě jednou.'
  }
  return get_common_error_message(error)
}

export function is_outdated_order_error(error: unknown) {
  return error instanceof ApiValidationError || (error instanceof ApiError && error.status === 409)
}
