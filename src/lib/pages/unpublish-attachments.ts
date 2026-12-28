import { get_documents, unpublish_document } from '$lib/api/documents'
import { ApiError } from '$lib/errors'
import type { AdminDocument, AdminPage } from '../../types/page'
import { get_page_error_message } from './page-messages'
import { join_list, split_attachments } from './placements'

const NOT_PUBLISHED = 'Document is not published.'

export type UnpublishedAttachments = {
  // Ids of the documents that are off the website now.
  unpublished: string[]
  // Titles of those somebody linked from another place after the question was asked.
  kept: string[]
  // Titles of those that could not be taken down, and the first reason.
  failed: string[]
  error: unknown
}

// Takes down the attachments the user agreed to. Their use is read again first, so a document
// linked from elsewhere meanwhile is left alone. One failure does not stop the others.
export async function unpublish_attachments(
  page: Pick<AdminPage, 'id' | 'documents'>,
  agreed: Pick<AdminDocument, 'id' | 'title'>[]
): Promise<UnpublishedAttachments> {
  const result: UnpublishedAttachments = { unpublished: [], kept: [], failed: [], error: null }
  let library: AdminDocument[]
  try {
    library = (await get_documents()).data
  } catch (error) {
    return { ...result, failed: agreed.map(({ title }) => title), error }
  }
  const { kept } = split_attachments(page, library)
  for (const { id, title } of agreed) {
    if (kept.some((document) => document.id === id)) {
      result.kept.push(title)
      continue
    }
    try {
      await unpublish_document(id)
    } catch (error) {
      // Somebody else was faster, which is what was wanted.
      if (!(error instanceof ApiError && error.message === NOT_PUBLISHED)) {
        result.failed.push(title)
        result.error ??= error
        continue
      }
    }
    result.unpublished.push(id)
  }
  return result
}

// Which of the agreed attachments are still public, or null when none is. `opening` says what
// happened to the page.
export function describe_left_attachments(
  { kept, failed, error }: UnpublishedAttachments,
  opening: string
) {
  if (kept.length === 0 && failed.length === 0) {
    return null
  }
  const name = (titles: string[]) => join_list(titles.map((title) => `„${title}“`))
  return {
    title: 'Některé přílohy zůstaly na webu',
    text: [
      opening,
      failed.length > 0 &&
        `Nepodařilo se stáhnout: ${name(failed)}. ${get_page_error_message(error)} Přílohu stáhnete v jejím vlastním formuláři.`,
      kept.length > 0 && `Mezitím se začaly používat i jinde: ${name(kept)}.`,
    ]
      .filter(Boolean)
      .join(' '),
  }
}
