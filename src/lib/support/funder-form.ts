import type { ConfirmationRequest } from '$lib/confirmation.svelte'
import { ApiError, ApiValidationError } from '$lib/errors'
import type { AdminFunder } from '../../types/support'
import type { FunderRequest } from '../../types/api'
import { get_support_common_error, get_support_field_errors } from './support-messages'

// `maxFunderNameLength` and `maxLogoAltLength` in persefona-api.
export const FUNDER_LIMITS = { name: 200, logo_alt: 300 } as const

export type FunderFormData = { name: string; logo_alt: string }

export type FunderFormErrors = Partial<Record<keyof FunderFormData, string>>

export function to_funder_form_data(funder: AdminFunder | null): FunderFormData {
  return { name: funder?.name ?? '', logo_alt: funder?.logo_alt ?? '' }
}

// Counted like the API, by characters rather than UTF-16 code units.
const length = (value: string) => [...value].length

export function validate_funder_form(form: FunderFormData): FunderFormErrors {
  const errors: FunderFormErrors = {}
  const name = form.name.trim()
  if (name === '') {
    errors.name = 'Vyplňte jméno poskytovatele.'
  } else if (length(name) > FUNDER_LIMITS.name) {
    errors.name = `Jméno může mít nejvýše ${FUNDER_LIMITS.name} znaků.`
  }
  if (length(form.logo_alt.trim()) > FUNDER_LIMITS.logo_alt) {
    errors.logo_alt = `Text může mít nejvýše ${FUNDER_LIMITS.logo_alt} znaků.`
  }
  return errors
}

// An empty alternative text is sent as null: the website then reads the name.
export function to_funder_request(form: FunderFormData): FunderRequest {
  const logo_alt = form.logo_alt.trim()
  return { name: form.name.trim(), logo_alt: logo_alt === '' ? null : logo_alt }
}

export function is_funder_form_dirty(form: FunderFormData, funder: AdminFunder | null) {
  const saved = to_funder_form_data(funder)
  return form.name.trim() !== saved.name || form.logo_alt.trim() !== saved.logo_alt
}

const GENERAL_FIELD_ERRORS: Record<string, string> = {
  name: 'Jméno se nepodařilo uložit. Zkontrolujte ho a zkuste to znovu.',
  logo_alt: 'Text se nepodařilo uložit. Zkontrolujte ho a zkuste to znovu.',
  file: 'Server logo odmítl. Použijte obrázek PNG, WebP nebo JPEG.',
}

export function get_funder_field_errors(error: ApiValidationError) {
  return get_support_field_errors(error, GENERAL_FIELD_ERRORS)
}

export const FUNDER_NOT_FOUND = 'Poskytovatel už neexistuje. Mohl ho mezitím smazat někdo jiný.'

export function get_funder_error_message(error: unknown) {
  return get_support_common_error(error, FUNDER_NOT_FOUND)
}

// The types the picker offers and the API accepts (`images.ProcessLogoContext`). SVG is refused on
// purpose: it is a document that can carry scripts. The API decides from the bytes.
export const ACCEPTED_LOGO_TYPES = ['image/png', 'image/webp', 'image/jpeg']
export const ACCEPTED_LOGO_LABEL = 'PNG, WebP nebo JPEG'
export const MAX_LOGO_BYTES = 5 * 1024 * 1024
export const LOGO_HINT =
  'Logo nahrajte jako PNG s průhledným pozadím, aspoň 400 px široké. SVG převeďte na PNG. Logo se neořízne, jen se zmenší.'

// The website fits the logo into a box of 190 × 96 px beside the project. A logo narrower than
// 400 px gets blurred on sharp screens; one wider than 6 : 1 shrinks to a thin strip, and one
// taller than 1 : 2 to a narrow column, both too small to read.
export const LOGO_BOX = { width: 190, height: 96 } as const
export const MIN_LOGO_WIDTH = 400
const MAX_WIDE_RATIO = 6
const MIN_TALL_RATIO = 0.5

export type LogoSize = { width: number; height: number }

export type LogoWarning = { title: string; text: string }

function format_ratio(ratio: number) {
  return ratio.toLocaleString('cs-CZ', { maximumFractionDigits: 1 })
}

// How big the logo will be in the website's box, in CSS pixels.
export function get_logo_box_size({ width, height }: LogoSize): LogoSize {
  const scale = Math.min(LOGO_BOX.width / width, LOGO_BOX.height / height, 1)
  return { width: Math.round(width * scale), height: Math.round(height * scale) }
}

// Why the logo may look too small or blurred on the website. Only advice: it is still uploaded.
export function get_logo_warnings(size: LogoSize): LogoWarning[] {
  const { width, height } = size
  const warnings: LogoWarning[] = []
  const ratio = width / height
  const box = get_logo_box_size(size)

  if (width < MIN_LOGO_WIDTH) {
    warnings.push({
      title: 'Logo je užší, než doporučujeme',
      text: `Má ${width} × ${height} px. Na ostrých displejích může být rozmazané. Pokud máte větší verzi, nahrajte raději ji (aspoň ${MIN_LOGO_WIDTH} px na šířku).`,
    })
  }
  if (ratio > MAX_WIDE_RATIO) {
    warnings.push({
      title: 'Logo je hodně široké',
      text: `Poměr stran je ${format_ratio(ratio)} : 1. V rámečku na webu bude jen ${box.width} × ${box.height} px, takže může být nečitelné. Lépe poslouží verze loga s poměrem nejvýše 6 : 1, třeba se znakem nad textem.`,
    })
  } else if (ratio < MIN_TALL_RATIO) {
    warnings.push({
      title: 'Logo je hodně vysoké',
      text: `Poměr stran je 1 : ${format_ratio(1 / ratio)}. V rámečku na webu bude jen ${box.width} × ${box.height} px, takže může být nečitelné. Lépe poslouží verze loga na šířku nebo s poměrem nejvýše 1 : 2.`,
    })
  }
  return warnings
}

// The pixel size of a picked file. Null when the browser cannot read it; the API then decides.
export async function read_logo_size(file: Blob): Promise<LogoSize | null> {
  try {
    const bitmap = await createImageBitmap(file)
    const size = { width: bitmap.width, height: bitmap.height }
    bitmap.close()
    return size
  } catch {
    return null
  }
}

export function get_logo_error_message(action: 'upload' | 'remove', error: unknown) {
  if (action === 'upload' && error instanceof ApiValidationError) {
    return get_funder_field_errors(error).file ?? GENERAL_FIELD_ERRORS.file
  }
  if (action === 'upload' && error instanceof ApiError && error.status === 413) {
    return 'Logo může mít nejvýše 5 MB. Zmenšete ho a zkuste to znovu.'
  }
  if (error instanceof ApiError && error.status === 503) {
    return 'Úložiště obrázků je teď nedostupné. Zkuste to prosím za chvíli.'
  }
  return get_funder_error_message(error)
}

export function get_logo_confirmation(name: string): ConfirmationRequest {
  return {
    title: 'Odstranit logo',
    text: `Odstranit logo poskytovatele ${name}? Z webu zmizí hned; místo něj se u projektů ukáže jméno poskytovatele.`,
    confirm_label: 'Odstranit logo',
  }
}

export function get_funder_delete_confirmation(name: string): ConfirmationRequest {
  return {
    title: 'Smazat poskytovatele',
    text: `Smazat poskytovatele ${name}? Poskytovatel i jeho logo zmizí z administrace a nepůjdou obnovit.`,
    confirm_label: 'Smazat',
  }
}

export const FUNDER_IN_USE_HINT =
  'Smazat půjde, až u jeho projektů vyberete jiného poskytovatele, nebo projekty smažete.'

export function get_funder_delete_error_message(error: unknown) {
  if (error instanceof ApiError && error.status === 409) {
    return `Poskytovatel má projekty. ${FUNDER_IN_USE_HINT}`
  }
  return get_funder_error_message(error)
}
