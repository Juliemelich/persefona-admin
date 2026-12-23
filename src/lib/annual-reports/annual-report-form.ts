import { ApiError, ApiValidationError } from '$lib/errors'

// The same range as the API (`annualreports.MinYear`): there is no report for a year that has not
// ended, but one for the running year may be published once it is ready.
export const MIN_YEAR = 1990

export function get_current_year(now = new Date()) {
  return now.getFullYear()
}

// The bound value of a number field: null while it is empty or not a number.
export function validate_year(year: number | null, current_year: number) {
  if (year === null || Number.isNaN(year)) {
    return 'Vyplňte rok.'
  }
  if (!Number.isInteger(year) || year < MIN_YEAR || year > current_year) {
    return `Rok musí být celé číslo od ${MIN_YEAR} do ${current_year}.`
  }
  return ''
}

// The type the picker offers and the API accepts. The API decides from the bytes; a file outside
// this list is still sent and its error shown.
export const ACCEPTED_PDF_TYPES = ['application/pdf']
export const ACCEPTED_PDF_LABEL = 'PDF'
// `files.MaxPDFBytes` in persefona-api: 30 MiB, which the API words as 30 MB.
export const MAX_PDF_BYTES = 30 * 1024 * 1024

// The size the way the website shows it on the card (decimal units, one decimal place).
export function format_file_size(bytes: number) {
  const format = (value: number) => value.toLocaleString('cs-CZ', { maximumFractionDigits: 1 })
  if (bytes < 1_000_000) {
    return `${format(bytes / 1000)} kB`
  }
  return `${format(bytes / 1_000_000)} MB`
}

// The API's reasons, in English, mapped to Czech. Every message of `annualreports/model.go` and
// `annualreports/file_handlers.go` that reaches a field is here; one the admin does not know gets
// a general text for its field.
export function get_api_messages(current_year: number): Record<string, string> {
  return {
    'Year is required.': 'Vyplňte rok.',
    'Year must be between 1990 and the current year.': `Rok musí být od ${MIN_YEAR} do ${current_year}. Zprávu za rok, který ještě neskončil, nejde přidat dopředu.`,
    'An annual report for this year already exists.':
      'Zpráva za tento rok už existuje. Najdete ji v seznamu výročních zpráv.',
    'Upload the PDF before publishing.': 'Před publikováním nahrajte soubor PDF.',
    'A PDF file is required in the "file" field.': 'Vyberte soubor PDF.',
    'The PDF must not exceed 30 MB.': 'PDF může mít nejvýše 30 MB. Zmenšete ho a zkuste to znovu.',
    'The file is not a valid PDF.':
      'Soubor není platné PDF. Uložte zprávu znovu jako PDF a zkuste to znovu.',
    'Encrypted or password-protected PDFs are not accepted.':
      'PDF je chráněné heslem nebo šifrované. Uložte ho bez hesla a ochrany a nahrajte znovu.',
    'The upload was interrupted. Try again.': 'Nahrávání se přerušilo. Zkuste to znovu.',
  }
}

const GENERAL_FIELD_ERRORS: Record<string, string> = {
  year: 'Rok se nepodařilo uložit. Zkontrolujte ho a zkuste to znovu.',
  file: 'Server soubor odmítl. Zkontrolujte, že jde o PDF bez hesla, a zkuste to znovu.',
}

// The server's field errors in Czech, one message per field.
export function get_server_field_errors(error: ApiValidationError, current_year: number) {
  const messages = get_api_messages(current_year)
  const errors: Record<string, string> = {}
  for (const { field, message } of error.errors) {
    errors[field] ??= messages[message] ?? GENERAL_FIELD_ERRORS[field] ?? GENERAL_FIELD_ERRORS.year
  }
  return errors
}

const COMMON_ERRORS = {
  not_found: 'Zpráva už neexistuje. Mohl ji mezitím smazat někdo jiný.',
  session: 'Přihlášení vypršelo. Přihlaste se prosím znovu.',
  network: 'Zkontrolujte připojení k internetu a zkuste to znovu.',
  other: 'Zkuste to prosím znovu. Pokud se chyba opakuje, kontaktujte správce.',
}

export function get_common_error_message(error: unknown) {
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

export function get_upload_error_message(error: unknown, current_year: number) {
  if (error instanceof ApiValidationError) {
    return get_server_field_errors(error, current_year).file ?? GENERAL_FIELD_ERRORS.file
  }
  // Too many uploads at once, or the file storage is down: both pass.
  if (error instanceof ApiError && error.status === 503) {
    return 'Nahrávání je teď přetížené nebo nedostupné. Zkuste to prosím za chvíli.'
  }
  return get_common_error_message(error)
}
