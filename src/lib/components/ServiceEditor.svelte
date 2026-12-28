<script lang="ts">
  import { tick, untrack } from 'svelte'
  import { goto } from '$app/navigation'
  import { resolve } from '$app/paths'
  import type { AdminService } from '../../types/service'
  import LanguageTabs from './LanguageTabs.svelte'
  import LeaveGuard from './LeaveGuard.svelte'
  import ServiceForm from './ServiceForm.svelte'

  // Both languages of one service. A new service has only the Czech form; the saved one then opens on
  // its own address with both.
  let {
    service,
    onservice,
  }: {
    // Null for a new service.
    service: AdminService | null
    onservice: (service: AdminService) => void
  } = $props()

  // Decided once: tabs appearing around a form would throw its unsaved texts away.
  const has_tabs = untrack(() => service !== null)

  let is_czech_dirty = $state(false)
  let is_english_dirty = $state(false)
  let is_czech_busy = $state(false)
  let is_english_busy = $state(false)
  let guard = $state<LeaveGuard | null>(null)

  // The saved service opens in place of the empty form, so going back does not offer it again.
  async function open_saved({ id }: AdminService) {
    if (has_tabs) {
      return
    }
    await tick()
    await goto(resolve('/services/[id]', { id }), { replaceState: true })
  }

  async function open_list() {
    guard?.allow()
    await goto(resolve('/services'))
  }
</script>

{#snippet czech()}
  <ServiceForm
    language="cs"
    {service}
    disabled={is_english_busy}
    bind:is_busy={is_czech_busy}
    bind:is_dirty={is_czech_dirty}
    {onservice}
    onsaved={open_saved}
    ondeleted={open_list}
  />
{/snippet}

{#if has_tabs && service}
  <LanguageTabs
    id="service"
    translation={service.translations.en}
    {is_czech_dirty}
    {is_english_dirty}
    {czech}
  >
    {#snippet english()}
      <ServiceForm
        language="en"
        {service}
        disabled={is_czech_busy}
        is_other_dirty={is_czech_dirty}
        bind:is_busy={is_english_busy}
        bind:is_dirty={is_english_dirty}
        {onservice}
      />
    {/snippet}
  </LanguageTabs>
{:else}
  {@render czech()}
{/if}

<LeaveGuard bind:this={guard} is_dirty={is_czech_dirty || is_english_dirty} />
