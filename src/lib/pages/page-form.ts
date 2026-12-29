import { get_reading_words, has_visible_text } from '$lib/articles/reading-minutes'
import type { ConfirmationRequest } from '$lib/confirmation.svelte'
import type { PageRequest } from '../../types/api'
import type { AdminDocument, AdminPage, AdminPageMinimal } from '../../types/page'
import { has_working_marker } from '$lib/translation/translation'
import { PAGE_MARKER_MESSAGE } from './page-messages'
import { describe_disappearance, describe_other_use, split_attachments } from './placements'
import { RECORD_ACTION_LABELS, type RecordAction } from './record-actions'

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
  if (has_working_marker(form.title)) {
    errors.title = PAGE_MARKER_MESSAGE
  }
  if (has_working_marker(form.lead)) {
    errors.lead = PAGE_MARKER_MESSAGE
  }
  if (has_working_marker(get_reading_words(form.content_html).join(' '))) {
    errors.content_html = PAGE_MARKER_MESSAGE
  }
  return errors
}

export function validate_page_form(form: PageFormData, is_public: boolean): PageFormErrors {
  const errors = is_public ? get_publish_errors(form) : {}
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

// „Jak poznám násilí“ has an address of its own on the website.
export function get_page_path({ system_key, slug }: Pick<AdminPageMinimal, 'system_key' | 'slug'>) {
  return system_key === 'recognise_violence' ? '/jak-poznam-nasili' : `/informace/${slug}`
}

// What staff should know about the pages the website refers to by name. The contacts at the end of
// „Jak poznám násilí“ are in the website code, so an edit cannot remove them.
export const SYSTEM_PAGE_NOTES: Record<string, string> = {
  privacy:
    'Web s touto stránkou počítá: její adresa se nemění a nejde smazat. Odkaz na ni v patičce webu zapne správce, až bude zveřejněná.',
  recognise_violence:
    'Vede na ni odkaz z úvodní stránky, její adresa se nemění a nejde smazat. Dokud není zveřejněná, web místo textu ukáže krátkou větu s linkou pomoci. Z nadpisů H2 web sám skládá obsah stránky a na konec přidává kontakty.',
}

// Why a stored page cannot be deleted, or '' when it can.
export function get_page_delete_block({
  system_key,
  placements,
}: Pick<AdminPageMinimal, 'system_key' | 'placements'>) {
  if (system_key !== null) {
    return 'Tuto stránku web potřebuje, smazat ji nejde.'
  }
  return placements.length > 0 ? 'Smazat půjde, až zrušíte zaškrtnutí všech míst a uložíte to.' : ''
}

function describe_attachments(
  page: Pick<AdminPage, 'id' | 'documents'>,
  library: AdminDocument[] | null
): Pick<ConfirmationRequest, 'option' | 'note'> {
  if (library === null) {
    const published = page.documents.filter(({ status }) => status === 'published')
    return published.length === 0
      ? {}
      : {
          note: {
            text: 'Nepodařilo se zjistit, kde všude se přílohy používají, proto zůstanou na webu. Stáhnout je můžete zvlášť:',
            items: published.map(({ title }) => `„${title}“`),
          },
        }
  }
  const { removable, kept } = split_attachments(page, library)
  return {
    ...(removable.length > 0 && {
      option: {
        label: 'Stáhnout z webu i přílohy',
        items: removable.map(({ title }) => `„${title}“`),
      },
    }),
    ...(kept.length > 0 && {
      note: {
        text: 'Na webu zůstanou přílohy, které se používají i jinde:',
        items: kept.map((document) => describe_other_use(document, page.id)),
      },
    }),
  }
}

// `library` says where the attachments are used; null when it could not be loaded, and they stay on
// the website then.
export function get_page_confirmation(
  action: RecordAction,
  page: Pick<AdminPage, 'id' | 'system_key' | 'title' | 'status' | 'placements' | 'documents'>,
  library: AdminDocument[] | null
): ConfirmationRequest | null {
  if (action === 'unpublish') {
    const disappearance = describe_disappearance({ pages: [], placements: page.placements })
    // The website always links to this page, so its address keeps working without the text.
    const address =
      page.system_key === 'recognise_violence'
        ? 'Na její adrese zůstane jen krátká věta s linkou pomoci.'
        : 'Její adresa přestane fungovat.'
    return {
      title: 'Stáhnout stránku z webu',
      text: `Stáhnout stránku „${page.title}“ z webu? ${disappearance ? `${disappearance} ` : ''}${address} Stránka se vrátí mezi koncepty.`,
      confirm_label: RECORD_ACTION_LABELS.unpublish,
      ...describe_attachments(page, library),
    }
  }
  if (action === 'delete') {
    return {
      title: 'Smazat stránku',
      text: `Smazat stránku „${page.title}“? Zmizí z administrace i z webu a nepůjde obnovit.${page.documents.length > 0 ? ' Její přílohy zůstanou v administraci jako samostatné dokumenty.' : ''}`,
      confirm_label: RECORD_ACTION_LABELS.delete,
      ...(page.status === 'published' && describe_attachments(page, library)),
    }
  }
  return null
}
