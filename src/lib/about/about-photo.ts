import type { ConfirmationRequest } from '$lib/confirmation.svelte'
import { ApiError, ApiValidationError } from '$lib/errors'

// The types the file picker offers and the API accepts (`internal/images`). The API decides; a file
// outside this list is still sent and its error shown.
export const ACCEPTED_PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp']
export const ACCEPTED_PHOTO_LABEL = 'JPEG, PNG nebo WebP'
export const MAX_PHOTO_BYTES = 10 * 1024 * 1024

// The website shows the photo full width at a fixed height (240, 340 and 440 px), so its shape on a
// computer is about 2.8 : 1 and on a phone about 1.4 : 1, cropped to the middle. 1320 × 880 px fills
// the computer slot sharply; a photo wider than 3 : 1 has too few pixels in height for it, and a
// portrait photo loses most of its height in every slot.
export const RECOMMENDED_PHOTO = { width: 1320, height: 880 } as const
const MAX_RATIO = 3

export type PhotoSize = { width: number; height: number }

export type PhotoWarning = { title: string; text: string }

function format_ratio(ratio: number) {
  return ratio.toLocaleString('cs-CZ', { maximumFractionDigits: 1 })
}

// Why the photo may look blurred or badly cropped on the website. Only advice: the photo can still
// be uploaded.
export function get_photo_warnings({ width, height }: PhotoSize): PhotoWarning[] {
  const warnings: PhotoWarning[] = []
  const ratio = width / height

  if (width < RECOMMENDED_PHOTO.width || height < RECOMMENDED_PHOTO.height) {
    warnings.push({
      title: 'Fotka je menší, než doporučujeme',
      text: `Má ${width} × ${height} px. Web ji na velkých obrazovkách roztáhne, takže může být rozmazaná. Pokud máte větší verzi, nahrajte raději ji (aspoň ${RECOMMENDED_PHOTO.width} × ${RECOMMENDED_PHOTO.height} px).`,
    })
  }
  if (ratio > MAX_RATIO) {
    warnings.push({
      title: 'Fotka je hodně široká',
      text: `Poměr stran je ${format_ratio(ratio)} : 1. Na mobilu se z ní ukáže jen úzký pruh uprostřed a na počítači může být rozmazaná, protože je na výšku příliš malá. Lépe poslouží fotka s poměrem nejvýše 3 : 1.`,
    })
  } else if (ratio < 1) {
    warnings.push({
      title: 'Fotka je na výšku',
      text: 'Web ukazuje fotku na šířku, takže z ní zůstane jen pruh ze středu a horní i dolní část se ořízne. Lépe poslouží fotka na šířku.',
    })
  }

  return warnings
}

// The size the photo will have on the server: browsers apply the EXIF orientation when decoding,
// as the API does. Null when the browser cannot read the file; the API then decides alone.
export async function read_photo_size(file: Blob): Promise<PhotoSize | null> {
  try {
    const bitmap = await createImageBitmap(file)
    const size = { width: bitmap.width, height: bitmap.height }
    bitmap.close()
    return size
  } catch {
    return null
  }
}

export type PhotoAction = 'upload' | 'remove'

export const PHOTO_ACTION_DONE: Record<PhotoAction, string> = {
  upload: 'Fotka byla nahrána.',
  remove: 'Fotka byla odstraněna.',
}

export const PHOTO_ACTION_ERROR_TITLES: Record<PhotoAction, string> = {
  upload: 'Fotku se nepodařilo nahrát',
  remove: 'Fotku se nepodařilo odstranit',
}

export const PHOTO_CONFIRMATION: ConfirmationRequest = {
  title: 'Odstranit fotku poradny',
  text: 'Odstranit fotku ze stránky Kdo jsme? Z webu zmizí hned. Popis fotky zůstane uložený pro příští fotku.',
  confirm_label: 'Odstranit fotku',
}

// The API's reasons for refusing a photo file (`aboutpage/photo_handlers.go`). Those about the file
// type are left out: the general message already names the accepted types.
const API_PHOTO_MESSAGES: Record<string, string> = {
  'File must not exceed 10 MiB.': 'Fotka může mít nejvýše 10 MiB.',
  'Image must be at most 8000×8000 pixels.': 'Fotka může mít nejvýše 8000 × 8000 pixelů.',
}

export function get_photo_error_message(action: PhotoAction, error: unknown) {
  if (action === 'upload' && error instanceof ApiValidationError) {
    if (error.errors.some(({ field }) => field === 'photo_alt')) {
      return 'Nejdřív vyplňte popis fotky pro čtečky a pak fotku vyberte znovu.'
    }
    // The API words its reasons in English; only the known ones are shown, in Czech.
    const reasons = error.errors.map(({ message }) => API_PHOTO_MESSAGES[message]).filter(Boolean)
    return [
      `Server fotku odmítl. Použijte fotku ve formátu ${ACCEPTED_PHOTO_LABEL}.`,
      ...new Set(reasons),
    ].join(' ')
  }
  if (action === 'upload' && error instanceof ApiError && error.status === 413) {
    return 'Fotka je příliš velká. Zmenšete ji a zkuste to znovu.'
  }
  if (action === 'upload' && error instanceof ApiError && error.status === 415) {
    return `Server fotku odmítl. Použijte fotku ve formátu ${ACCEPTED_PHOTO_LABEL}.`
  }
  if (error instanceof ApiError && error.status === 503) {
    return 'Úložiště fotek je teď nedostupné. Zkuste to prosím za chvíli.'
  }
  if (error instanceof ApiError && error.status === 401) {
    return 'Přihlášení vypršelo. Přihlaste se prosím znovu.'
  }
  if (error instanceof TypeError) {
    return 'Zkontrolujte připojení k internetu a zkuste to znovu.'
  }
  return 'Zkuste to prosím znovu. Pokud se chyba opakuje, kontaktujte správce.'
}
