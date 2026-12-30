<script lang="ts">
  import { beforeNavigate, goto } from '$app/navigation'
  import { resolve } from '$app/paths'
  import { onMount } from 'svelte'
  import { Confirmation } from '$lib/confirmation.svelte'
  import { watch_unsaved_changes } from '$lib/unsaved-changes'
  import ConfirmDialog from './ConfirmDialog.svelte'

  // Asks before leaving a screen with unsaved changes. Logging out asks in the root layout.
  let { is_dirty }: { is_dirty: boolean } = $props()

  let is_leaving = false

  const confirmation = new Confirmation()

  onMount(() => watch_unsaved_changes(() => is_dirty && !is_leaving))

  // For a step that leaves on purpose, such as after deleting the record.
  export function allow() {
    is_leaving = true
  }

  beforeNavigate((navigation) => {
    // Signed out, nothing could be saved here anyway. Logging out has already asked.
    const is_signed_out = navigation.to?.url.pathname === resolve('/login')
    if (is_leaving || is_signed_out || !is_dirty) {
      return
    }
    navigation.cancel()
    // Closing or reloading the page: cancelling makes the browser ask by itself.
    if (navigation.willUnload || !navigation.to) {
      return
    }
    leave_after_question(
      navigation.to.url,
      navigation.type === 'popstate' ? navigation.delta : undefined
    )
  })

  async function leave_after_question(url: URL, delta: number | undefined) {
    const is_confirmed = await confirmation.ask({
      title: 'Odejít bez uložení',
      text: 'Máte tu neuložené změny. Když odejdete, přijdete o ně.',
      confirm_label: 'Odejít bez uložení',
    })
    if (!is_confirmed) {
      return
    }
    is_leaving = true
    if (delta) {
      history.go(delta)
    } else {
      // eslint-disable-next-line svelte/no-navigation-without-resolve -- the address of a link that was already resolved
      await goto(url)
    }
  }
</script>

<ConfirmDialog {confirmation} />
