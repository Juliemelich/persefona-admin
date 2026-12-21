import type { ConfirmationRequest } from '$lib/confirmation.svelte'
import { ApiError, ApiValidationError } from '$lib/errors'

// The types the file picker offers. The API decides what it accepts and answers anything else with
// a field error, so a file outside this list is still sent and its error shown.
export const ACCEPTED_COVER_TYPES = ['image/jpeg', 'image/png', 'image/webp']

export type CoverAction = 'upload' | 'remove'

export const COVER_ACTION_DONE: Record<CoverAction, string> = {
  upload: 'Obrázek byl nahrán.',
  remove: 'Obrázek byl odstraněn.',
}

export const COVER_ACTION_ERROR_TITLES: Record<CoverAction, string> = {
  upload: 'Obrázek se nepodařilo nahrát',
  remove: 'Obrázek se nepodařilo odstranit',
}

// The cover endpoints change the stored article at once, unlike the form fields, which wait for a
// save. Removing therefore needs an explicit yes, like the other destructive actions.
export function get_cover_confirmation(title: string): ConfirmationRequest {
  return {
    title: 'Odstranit úvodní obrázek',
    text: `Odstranit úvodní obrázek článku „${title}“? Obrázek se smaže hned, ne až při uložení formuláře.`,
    confirm_label: 'Odstranit obrázek',
  }
}

// The API's reasons for refusing a cover file (`cover_handlers.go`). Those about the file type are
// left out: the general message already names the accepted types.
const API_COVER_MESSAGES: Record<string, string> = {
  'File must not exceed 10 MiB.': 'Obrázek může mít nejvýše 10 MiB.',
  'Image must be at most 8000×8000 pixels.': 'Obrázek může mít nejvýše 8000 × 8000 pixelů.',
}

export function get_cover_error_message(action: CoverAction, error: unknown) {
  if (action === 'upload' && error instanceof ApiValidationError) {
    if (error.errors.some(({ field }) => field === 'cover_image_alt')) {
      return 'Nejdřív uložte popis obrázku a potom nahrajte úvodní obrázek.'
    }
    // The API words its reasons in English; only the known ones are shown, in Czech.
    const reasons = error.errors.map(({ message }) => API_COVER_MESSAGES[message]).filter(Boolean)
    return [
      'Server obrázek odmítl. Použijte obrázek JPEG, PNG nebo WebP.',
      ...new Set(reasons),
    ].join(' ')
  }
  if (action === 'upload' && error instanceof ApiError && error.status === 413) {
    return 'Obrázek je příliš velký. Zmenšete ho a zkuste to znovu.'
  }
  if (action === 'upload' && error instanceof ApiError && error.status === 415) {
    return 'Server obrázek odmítl. Použijte obrázek JPEG, PNG nebo WebP.'
  }
  if (error instanceof ApiError && error.status === 404) {
    return 'Článek už neexistuje. Mohl ho mezitím smazat někdo jiný.'
  }
  if (error instanceof ApiError && error.status === 401) {
    return 'Přihlášení vypršelo. Přihlaste se prosím znovu.'
  }
  if (error instanceof TypeError) {
    return 'Zkontrolujte připojení k internetu a zkuste to znovu.'
  }
  return 'Zkuste to prosím znovu. Pokud se chyba opakuje, kontaktujte správce.'
}
