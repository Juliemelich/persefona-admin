export type ConfirmationRequest = {
  title: string
  text: string
  confirm_label: string
}

// One pending yes-or-no question for a ConfirmDialog. `ask` resolves true once confirmed, false once
// the dialog is closed any other way, so a caller awaits it where it used to call window.confirm.
export class Confirmation {
  request = $state<ConfirmationRequest | null>(null)
  #resolve: ((is_confirmed: boolean) => void) | null = null

  ask(request: ConfirmationRequest) {
    // A question still open is answered no before the new one replaces it.
    this.answer(false)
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
