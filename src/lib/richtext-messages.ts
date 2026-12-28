// Shared by every form with a formatted text: `richtext.MsgUnstableHTML` in persefona-api, sent when
// broken markup cannot be repaired. It can only come from pasted text, never from the toolbar.
export const UNSTABLE_HTML_MESSAGE =
  'Formátování textu je poškozené a nešlo opravit. Text zkopírujte bez formátování, vložte ho znovu a formátujte tlačítky nad textem.'

export const RICHTEXT_API_MESSAGES: Record<string, string> = {
  'The formatting is broken and could not be repaired. Remove the formatting and try again.':
    UNSTABLE_HTML_MESSAGE,
}
