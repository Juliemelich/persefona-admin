import { ApiError, ApiValidationError } from '$lib/errors'
import { API_MARKER_MESSAGE, TRANSLATION_MESSAGES } from '$lib/translation/translation'

// The earliest year of support (`support.MinYear` in persefona-api). The latest is next year, so
// the coming year can be prepared as a draft.
export const MIN_SUPPORT_YEAR = 2005

export function get_max_support_year(now = new Date()) {
  return now.getFullYear() + 1
}

// Every message of persefona-api `internal/support` that reaches a field, in Czech. The ones with
// a number are matched by pattern below. A message the admin does not know gets a general text for
// its field, never the English one.
export function get_support_api_messages(
  max_year = get_max_support_year()
): Record<string, string> {
  return {
    [API_MARKER_MESSAGE]: TRANSLATION_MESSAGES.marker,
    'Must not be null.': 'Vyplňte toto pole.',
    'Name is required.': 'Vyplňte jméno poskytovatele.',
    'A funder with this name already exists.':
      'Poskytovatel s tímto jménem už existuje. Najdete ho v seznamu poskytovatelů.',
    'Title is required.': 'Vyplňte název projektu.',
    'Perex is required.': 'Vyplňte popis projektu. Bez něj by karta na webu byla prázdná.',
    'Start date is required.': 'Vyplňte začátek projektu.',
    'Enter a date as YYYY-MM-DD.': 'Zadejte platné datum.',
    'Date must be between 1990 and 2100.': 'Datum musí být mezi lety 1990 a 2100.',
    'End date must not be before the start date.': 'Konec nesmí být před začátkem projektu.',
    'Funder not found.':
      'Vybraný poskytovatel už neexistuje. Mohl ho mezitím smazat někdo jiný. Vyberte jiného.',
    'Year is required.': 'Vyplňte rok.',
    'Year must be between 2005 and next year.': `Rok musí být od ${MIN_SUPPORT_YEAR} do ${max_year}.`,
    'This year already exists.': 'Tento rok už existuje. Najdete ho v seznamu roků podpory.',
    'Project list is required.': 'Seznam projektů chybí. Obnovte stránku a zkuste to znovu.',
    'Project not found.':
      'Projekt už neexistuje. Mohl ho mezitím smazat někdo jiný. Obnovte stránku.',
    'Duplicate item.': 'Projekt je v seznamu dvakrát. Obnovte stránku a zkuste to znovu.',
    'Add at least one project before publishing.':
      'Před zveřejněním přidejte do roku aspoň jeden projekt a uložte ho.',
    'File must be a PNG, WebP or JPEG image. Convert SVG to PNG.':
      'Logo musí být obrázek PNG, WebP nebo JPEG. SVG převeďte na PNG.',
    'A PNG, WebP or JPEG image is required in the "file" field.':
      'Vyberte logo ve formátu PNG, WebP nebo JPEG.',
    'File must not exceed 5 MiB.': 'Logo může mít nejvýše 5 MB. Zmenšete ho a zkuste to znovu.',
    'Image must be at most 8000×8000 pixels.': 'Logo může mít nejvýše 8000 × 8000 pixelů.',
  }
}

const PATTERNS: [RegExp, (count: string) => string][] = [
  [/^Must not exceed (\d+) characters\.$/, (count) => `Text může mít nejvýše ${count} znaků.`],
  [
    /^Must not contain more than (\d+) items\.$/,
    (count) => `Rok může mít nejvýše ${count} projektů.`,
  ],
]

export function translate_support_message(message: string, max_year = get_max_support_year()) {
  const known = get_support_api_messages(max_year)[message]
  if (known) {
    return known
  }
  for (const [pattern, translate] of PATTERNS) {
    const match = pattern.exec(message)
    if (match) {
      return translate(match[1])
    }
  }
  return null
}

const GENERAL_FIELD_ERROR = 'Pole se nepodařilo uložit. Zkontrolujte ho a zkuste to znovu.'

// The server's field errors in Czech, one message per field. `project_ids[3]` stays as the API
// names it, so the page can point at the row.
export function get_support_field_errors(
  error: ApiValidationError,
  general: Record<string, string> = {},
  max_year = get_max_support_year()
) {
  const errors: Record<string, string> = {}
  for (const { field, message } of error.errors) {
    const base_field = field.replace(/\[\d+\]$/, '')
    errors[field] ??=
      translate_support_message(message, max_year) ?? general[base_field] ?? GENERAL_FIELD_ERROR
  }
  return errors
}

const COMMON_ERRORS = {
  session: 'Přihlášení vypršelo. Přihlaste se prosím znovu.',
  network: 'Zkontrolujte připojení k internetu a zkuste to znovu.',
  other: 'Zkuste to prosím znovu. Pokud se chyba opakuje, kontaktujte správce.',
}

// `not_found` names the record: „Projekt už neexistuje…“.
export function get_support_common_error(error: unknown, not_found: string) {
  if (error instanceof ApiError && error.status === 404) {
    return not_found
  }
  if (error instanceof ApiError && error.status === 401) {
    return COMMON_ERRORS.session
  }
  if (error instanceof TypeError) {
    return COMMON_ERRORS.network
  }
  return COMMON_ERRORS.other
}

// `YYYY-MM-DD` as the website writes it: „1. 3. 2026“.
export function format_date(value: string) {
  const [year, month, day] = value.split('-').map(Number)
  return `${day}. ${month}. ${year}`
}

// The period as the website card shows it: „1. 3. 2026 – 28. 2. 2027“, or „od 1. 3. 2026“.
export function format_period(starts_on: string, ends_on: string | null) {
  return ends_on === null
    ? `od ${format_date(starts_on)}`
    : `${format_date(starts_on)} – ${format_date(ends_on)}`
}
