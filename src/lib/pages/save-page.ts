import {
  post_document,
  publish_document,
  put_document,
  put_document_file,
} from '$lib/api/documents'
import type { UploadOptions } from '$lib/api/fetch'
import {
  post_page,
  publish_page,
  put_page,
  put_page_documents,
  put_page_placements,
} from '$lib/api/pages'
import type {
  AdminDocument,
  AdminPage,
  AdminPageDocument,
  PlacementName,
  PublishStatus,
} from '../../types/page'
import { validate_document_form } from './document-form'
import { to_page_request, type PageFormData } from './page-form'
import { has_working_marker } from '$lib/translation/translation'
import { has_same_placements, sort_placements } from './placements'

const NEW_ATTACHMENT_TITLE = 'Nová příloha'

// A PDF under the text of a page: one from the library, or one picked in the form. The picked one
// becomes a document of its own when the page is saved.
export type Attachment = {
  // Tells the rows apart; not the id of the document.
  id: string
  // As the row is called while its own title is empty.
  title: string
  // Null until the document exists.
  document_id: string | null
  status: PublishStatus
  // Set only until the page with it is completely saved.
  added: { title: string; file: File | null; file_name: string } | null
}

export function to_attachment({
  id,
  title,
  status,
}: Pick<AdminPageDocument, 'id' | 'title' | 'status'>): Attachment {
  return { id: `document-${id}`, title, document_id: id, status, added: null }
}

export function create_attachment(id: string, file: File): Attachment {
  return {
    id,
    title: NEW_ATTACHMENT_TITLE,
    document_id: null,
    status: 'draft',
    added: { title: '', file, file_name: file.name },
  }
}

export function rename_attachment(attachment: Attachment, title: string): Attachment {
  return attachment.added === null
    ? attachment
    : {
        ...attachment,
        title: title.trim() || NEW_ATTACHMENT_TITLE,
        added: { ...attachment.added, title },
      }
}

export function has_attachment_changes(attachments: Attachment[], stored: AdminPageDocument[]) {
  return (
    attachments.some(({ added }) => added !== null) ||
    attachments.map(({ document_id }) => document_id).join() !== stored.map(({ id }) => id).join()
  )
}

// What the attachments miss, by row. `library` is empty while it is not loaded; the API then
// refuses an unfinished document itself.
export function validate_attachments(
  attachments: Attachment[],
  library: AdminDocument[],
  { is_public, publish }: { is_public: boolean; publish: boolean }
) {
  const errors: Record<string, string> = {}
  for (const { id, document_id, status, added } of attachments) {
    if (added !== null) {
      const { title } = validate_document_form({ title: added.title, language: 'cs' }, is_public)
      if (title) {
        errors[id] = title
      }
      continue
    }
    const document = library.find((other) => other.id === document_id)
    if (!publish || status === 'published' || !document) {
      continue
    }
    if (document.file_size_bytes === null) {
      errors[id] = 'Dokumentu chybí soubor PDF. Doplňte ho, nebo přílohu odeberte.'
    } else if (has_working_marker(document.title)) {
      errors[id] = 'Dokument má v názvu pracovní značku. Upravte ho, nebo přílohu odeberte.'
    }
  }
  return errors
}

// The API refused an attachment, not the page.
export class AttachmentError extends Error {
  name = 'AttachmentError'
  attachment_id: string

  constructor(attachment_id: string, cause: unknown) {
    super('The attachment could not be saved.', { cause })
    this.attachment_id = attachment_id
  }
}

export type PageChanges = {
  form: PageFormData
  are_texts_changed: boolean
  attachments: Attachment[]
  placements: PlacementName[]
  publish: boolean
}

// `save_document` for a page and its attachments. A page goes to the website with all its
// attachments: publishing it publishes its drafts first. On a page that is already there only the
// PDFs added now are published, never a document somebody took off the website on purpose.
export async function save_page(
  stored: AdminPage | null,
  { form, are_texts_changed, attachments, placements, publish }: PageChanges,
  steps: UploadOptions & {
    onstored: (page: AdminPage) => void
    // The row after each of its own steps.
    onattachment: (attachment: Attachment) => void
  }
) {
  const keep = ({ data }: { data: AdminPage }) => {
    steps.onstored(data)
    steps.abort_signal?.throwIfAborted()
    return data
  }
  const rows = attachments.map((attachment) => ({ ...attachment }))
  async function change_row(row: Attachment, request: () => Promise<{ data: AdminDocument }>) {
    let data: AdminDocument
    try {
      data = (await request()).data
    } catch (error) {
      steps.abort_signal?.throwIfAborted()
      throw new AttachmentError(row.id, error)
    }
    row.document_id = data.id
    row.status = data.status
  }

  let current = stored ?? keep(await post_page(to_page_request(form)))
  if (stored !== null && are_texts_changed) {
    current = keep(await put_page(current.id, to_page_request(form)))
  }

  for (const row of rows) {
    if (row.added === null) {
      continue
    }
    const request = { title: row.added.title.trim(), language: 'cs' } as const
    const { document_id } = row
    // An earlier attempt may have created it under another title; the same title changes nothing.
    await change_row(row, () =>
      document_id === null ? post_document(request) : put_document(document_id, request)
    )
    steps.onattachment({ ...row })
    const { file } = row.added
    if (file !== null) {
      await change_row(row, () => put_document_file(row.document_id!, file, steps))
      row.added = { ...row.added, file: null }
      steps.onattachment({ ...row })
    }
    steps.abort_signal?.throwIfAborted()
  }

  const document_ids = rows.map(({ document_id }) => document_id!)
  if (document_ids.join() !== current.documents.map(({ id }) => id).join()) {
    current = keep(await put_page_documents(current.id, { document_ids }))
  }
  if (!has_same_placements(current.placements, placements)) {
    current = keep(
      await put_page_placements(current.id, { placements: sort_placements(placements) })
    )
  }

  if (publish || current.status === 'published') {
    for (const row of rows) {
      if (row.status === 'draft' && (row.added !== null || current.status === 'draft')) {
        await change_row(row, () => publish_document(row.document_id!))
        steps.onattachment({ ...row })
        steps.abort_signal?.throwIfAborted()
        current = {
          ...current,
          documents: current.documents.map((document) =>
            document.id === row.document_id ? { ...document, status: 'published' } : document
          ),
        }
      }
    }
  }
  if (publish && current.status === 'draft') {
    current = keep(await publish_page(current.id))
  }
  return current
}
