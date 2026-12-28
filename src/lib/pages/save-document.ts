import {
  post_document,
  publish_document,
  put_document,
  put_document_file,
  put_document_placements,
} from '$lib/api/documents'
import type { UploadOptions } from '$lib/api/fetch'
import type { AdminDocument, PlacementName } from '../../types/page'
import { to_document_request, type DocumentFormData } from './document-form'
import { has_same_placements, sort_placements } from './placements'

export type DocumentChanges = {
  form: DocumentFormData
  placements: PlacementName[]
  // A newly picked PDF, null when the stored one stays.
  file: File | null
  publish: boolean
}

// Saves the whole form with one press of a button. The API has an endpoint for each part, so a
// failure can leave some of them stored: `onstored` hands over the record after each step and
// `onfilestored` drops the sent file, so saving again carries on instead of creating a second one.
// Publishing comes last, so nothing unfinished reaches the website. Rejects with the API error.
export async function save_document(
  stored: AdminDocument | null,
  { form, placements, file, publish }: DocumentChanges,
  steps: UploadOptions & {
    onstored: (document: AdminDocument) => void
    onfilestored: () => void
  }
) {
  const keep = ({ data }: { data: AdminDocument }) => {
    steps.onstored(data)
    steps.abort_signal?.throwIfAborted()
    return data
  }
  const request = to_document_request(form)

  let current = stored ?? keep(await post_document(request))
  if (current.title !== request.title || current.language !== request.language) {
    current = keep(await put_document(current.id, request))
  }
  if (file !== null) {
    current = keep(await put_document_file(current.id, file, steps))
    steps.onfilestored()
  }
  if (!has_same_placements(current.used_in.placements, placements)) {
    current = keep(
      await put_document_placements(current.id, { placements: sort_placements(placements) })
    )
  }
  if (publish && current.status === 'draft') {
    current = keep(await publish_document(current.id))
  }
  return current
}
