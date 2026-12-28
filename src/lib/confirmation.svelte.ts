export type ConfirmationRequest = {
  title: string
  text: string
  confirm_label: string
  // A checkbox, ticked from the start, for a further step the same answer may include. `items` name
  // what it concerns.
  option?: { label: string; items: string[] }
  // What stays as it is, named under the question.
  note?: { text: string; items: string[] }
}

// One pending yes-or-no question for a ConfirmDialog. `ask` resolves true once confirmed, false once
// the dialog is closed any other way, so a caller awaits it where it used to call window.confirm.
export class Confirmation {
  request = $state<ConfirmationRequest | null>(null)
  // The state of `option`; read it after `ask` resolved true.
  is_option_checked = $state(true)
  #resolve: ((is_confirmed: boolean) => void) | null = null

  ask(request: ConfirmationRequest) {
    // A question still open is answered no before the new one replaces it.
    this.answer(false)
    this.is_option_checked = true
    this.request = request
    return new Promise<boolean>((resolve) => {
      this.#resolve = resolve
    })
  }

  answer(is_confirmed: boolean) {
    const resolve = this.#resolve
    this.#resolve = null
    this.request = null
    resolve?.(is_confirmed)
  }
}
