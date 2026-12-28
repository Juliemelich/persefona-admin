import { get_reading_words, has_visible_text } from '$lib/articles/reading-minutes'
import type { ConfirmationRequest } from '$lib/confirmation.svelte'
import type { PageRequest } from '../../types/api'
import type { AdminPage, AdminPageMinimal } from '../../types/page'
import { PAGE_MARKER_MESSAGE, has_any_marker } from './page-messages'
import { describe_disappearance } from './placements'

// The limits of persefona-api `internal/pages`, counted in characters.
export const PAGE_LIMITS = { title: 120, lead: 300, content_html: 100_000 } as const
export const MIN_PAGE_DATE = '1990-01-01'
export const MAX_PAGE_DATE = '2100-12-31'

// `effective_on` as the date field gives it: `YYYY-MM-DD`, or '' while empty.
export type PageFormData = {
  title: string
  lead: string
  content_html: string
  effective_on: string
}

export type PageFormErrors = Partial<Record<keyof PageFormData, string>>

const length = (value: string) => [...value].length

// An empty editor holds `<p></p>`, which the API stores as no text.
const clean_html = (html: string) => (has_visible_text(html) ? html : '')

export function to_page_request(form: PageFormData): PageRequest {
  return {
    title: form.title.trim(),
    lead: form.lead.trim(),
    content_html: clean_html(form.content_html),
    effective_on: form.effective_on === '' ? null : form.effective_on,
  }
}

export function is_page_form_dirty(form: PageFormData, saved: PageFormData) {
  return JSON.stringify(to_page_request(form)) !== JSON.stringify(to_page_request(saved))
}

// What keeps the texts off the website. A draft may be saved with any of it; a published page is
// changed on the website at once, so it may not.
export function get_publish_errors(form: PageFormData): PageFormErrors {
  const errors: PageFormErrors = {}
  if (form.lead.trim() === '') {
    errors.lead = 'Na web patří i perex. Vyplňte ho.'
  }
  if (!has_visible_text(form.content_html)) {
    errors.content_html = 'Na web patří i text stránky. Vyplňte ho.'
  }
  if (has_any_marker(form.title)) {
    errors.title = PAGE_MARKER_MESSAGE
  }
  if (has_any_marker(form.lead)) {
    errors.lead = PAGE_MARKER_MESSAGE
  }
  if (has_any_marker(get_reading_words(form.content_html).join(' '))) {
    errors.content_html = PAGE_MARKER_MESSAGE
  }
  return errors
}

export function validate_page_form(form: PageFormData, is_published: boolean): PageFormErrors {
  const errors = is_published ? get_publish_errors(form) : {}
  if (form.title.trim() === '') {
    errors.title = 'Vyplňte název.'
  } else if (length(form.title.trim()) > PAGE_LIMITS.title) {
    errors.title = `Název může mít nejvýše ${PAGE_LIMITS.title} znaků.`
  }
  if (length(form.lead.trim()) > PAGE_LIMITS.lead) {
    errors.lead = `Perex může mít nejvýše ${PAGE_LIMITS.lead} znaků.`
  }
  if (length(form.content_html) > PAGE_LIMITS.content_html) {
    errors.content_html = 'Text je příliš dlouhý. Zkraťte ho, nebo ho rozdělte do více stránek.'
  }
  if (
    form.effective_on !== '' &&
    (form.effective_on < MIN_PAGE_DATE || form.effective_on > MAX_PAGE_DATE)
  ) {
    errors.effective_on = 'Datum musí být mezi lety 1990 a 2100.'
  }
  return errors
}

// Whether a subheading comes before any heading. Screen reader users move by headings, and a level
// skipped at the start hides what the subheading belongs to.
export function has_subheading_without_heading(html: string) {
  return /<h([23])[\s>]/.exec(html)?.[1] === '3'
}

// Why a draft cannot be published, or '' when it can. `form` is the saved text.
export function get_publish_block(form: PageFormData) {
  const errors = get_publish_errors(form)
  const texts = Object.values(errors)
  if (texts.length === 0) {
    return ''
  }
  return texts.includes(PAGE_MARKER_MESSAGE)
    ? 'Publikovat půjde, až text dokončíte a smažete z něj pracovní značku.'
    : `Publikovat půjde, až vyplníte ${errors.lead && errors.content_html ? 'perex a text' : errors.lead ? 'perex' : 'text'}.`
}

// „Jak poznám násilí“ has an address of its own on the website.
export function get_page_path({ system_key, slug }: Pick<AdminPageMinimal, 'system_key' | 'slug'>) {
  return system_key === 'recognise_violence' ? '/jak-poznam-nasili' : `/informace/${slug}`
}

// What staff should know about the pages the website refers to by name.
export const SYSTEM_PAGE_NOTES: Record<string, string> = {
  privacy:
    'Web s touto stránkou počítá: její adresa se nemění a nejde smazat. Odkaz na ni v patičce webu zapne správce, až bude publikovaná.',
  recognise_violence:
    'Web s touto stránkou počítá: její adresa se nemění a nejde smazat. Na webu je zatím připravená jen její adresa, text odsud se na ní ještě neukazuje.',
}

export type PageAction = 'publish' | 'unpublish' | 'delete'

export const PAGE_ACTION_LABELS: Record<PageAction, string> = {
  publish: 'Publikovat',
  unpublish: 'Stáhnout z webu',
  delete: 'Smazat',
}

// Without a full stop, so it can open a longer sentence too.
export const PAGE_ACTION_DONE: Record<PageAction, string> = {
  publish: 'Stránka byla publikována',
  unpublish: 'Stránka byla stažena z webu',
  delete: 'Stránka byla smazána',
}

export const PAGE_ACTION_ERROR_TITLES: Record<PageAction, string> = {
  publish: 'Stránku se nepodařilo publikovat',
  unpublish: 'Stránku se nepodařilo stáhnout z webu',
  delete: 'Stránku se nepodařilo smazat',
}

export function get_page_confirmation(
  action: PageAction,
  page: Pick<AdminPage, 'title' | 'placements' | 'documents'>
): ConfirmationRequest | null {
  if (action === 'unpublish') {
    const disappearance = describe_disappearance({ pages: [], placements: page.placements })
    return {
      title: 'Stáhnout stránku z webu',
      text: `Stáhnout stránku „${page.title}“ z webu? ${disappearance ? `${disappearance} ` : ''}Její adresa přestane fungovat. Stránka se vrátí mezi koncepty.`,
      confirm_label: PAGE_ACTION_LABELS.unpublish,
    }
  }
  if (action === 'delete') {
    return {
      title: 'Smazat stránku',
      text: `Smazat stránku „${page.title}“? Zmizí z administrace i z webu a nepůjde obnovit.${page.documents.length > 0 ? ' Její přílohy zůstanou v Dokumentech.' : ''}`,
      confirm_label: PAGE_ACTION_LABELS.delete,
    }
  }
  return null
}
