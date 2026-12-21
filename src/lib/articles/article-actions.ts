import type { ConfirmationRequest } from '$lib/confirmation.svelte'
import { ApiError, ApiValidationError } from '$lib/errors'

export type ArticleAction = 'publish' | 'unpublish' | 'delete'

export const ARTICLE_ACTION_LABELS: Record<ArticleAction, string> = {
  publish: 'Publikovat',
  unpublish: 'Stáhnout z webu',
  delete: 'Smazat',
}

export const ARTICLE_ACTION_PROGRESS: Record<ArticleAction, string> = {
  publish: 'Publikování…',
  unpublish: 'Stahování z webu…',
  delete: 'Mazání…',
}

// Without a full stop, so it can open a longer sentence too.
export const ARTICLE_ACTION_DONE: Record<ArticleAction, string> = {
  publish: 'Článek byl publikován',
  unpublish: 'Článek byl stažen z webu',
  delete: 'Článek byl smazán',
}

export const ARTICLE_ACTION_ERROR_TITLES: Record<ArticleAction, string> = {
  publish: 'Článek se nepodařilo publikovat',
  unpublish: 'Článek se nepodařilo stáhnout z webu',
  delete: 'Článek se nepodařilo smazat',
}

// Taking an article off the site and deleting it both need an explicit yes. A deleted article
// disappears from every list here, so this admin cannot bring it back.
export function get_action_confirmation(
  action: ArticleAction,
  title: string
): ConfirmationRequest | null {
  if (action === 'unpublish') {
    return {
      title: 'Stáhnout článek z webu',
      text: `Stáhnout článek „${title}“ z webu? Na webu přestane být vidět a vrátí se mezi koncepty.`,
      confirm_label: ARTICLE_ACTION_LABELS.unpublish,
    }
  }
  if (action === 'delete') {
    return {
      title: 'Smazat článek',
      text: `Smazat článek „${title}“? Smazaný článek zmizí z administrace a nepůjde obnovit.`,
      confirm_label: ARTICLE_ACTION_LABELS.delete,
    }
  }
  return null
}

export function get_action_error_message(action: ArticleAction, error: unknown) {
  if (action === 'publish' && error instanceof ApiValidationError) {
    return 'Článku chybí povinný obsah. Vyplňte název, perex a obsah a zkuste to znovu.'
  }
  if (error instanceof ApiError && error.status === 404) {
    return 'Článek už neexistuje. Mohl ho mezitím smazat někdo jiný.'
  }
  if (error instanceof ApiError && error.status === 409) {
    return action === 'publish'
      ? 'Článek už je publikovaný. Mohl ho mezitím publikovat někdo jiný.'
      : 'Článek už není publikovaný. Mohl ho mezitím stáhnout někdo jiný.'
  }
  if (error instanceof ApiError && error.status === 401) {
    return 'Přihlášení vypršelo. Přihlaste se prosím znovu.'
  }
  if (error instanceof TypeError) {
    return 'Zkontrolujte připojení k internetu a zkuste to znovu.'
  }
  return 'Zkuste to prosím znovu. Pokud se chyba opakuje, kontaktujte správce.'
}
