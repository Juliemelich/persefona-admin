<script lang="ts">
  import type { Snippet } from 'svelte'
  import type { TranslationState } from '../../types/translation'
  import TranslationStatusBadge from './TranslationStatusBadge.svelte'

  // „Česky“ and „English“ above the forms of one page or record, as ARIA tabs with automatic
  // activation. Both panels stay mounted, so unsaved edits of one language survive a look at the
  // other.
  type Language = 'cs' | 'en'

  let {
    id,
    translation,
    is_czech_dirty = false,
    is_english_dirty = false,
    czech,
    english,
  }: {
    id: string
    translation: Pick<TranslationState, 'status' | 'is_outdated'>
    is_czech_dirty?: boolean
    is_english_dirty?: boolean
    czech: Snippet
    english: Snippet
  } = $props()

  const LANGUAGES: { code: Language; label: string }[] = [
    { code: 'cs', label: 'Česky' },
    { code: 'en', label: 'English' },
  ]

  let selected = $state<Language>('cs')
  let tabs = $state<Partial<Record<Language, HTMLButtonElement>>>({})
  let is_dirty = $derived<Record<Language, boolean>>({
    cs: is_czech_dirty,
    en: is_english_dirty,
  })

  function handle_keydown(event: KeyboardEvent) {
    let next: Language
    if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
      next = selected === 'cs' ? 'en' : 'cs'
    } else if (event.key === 'Home') {
      next = 'cs'
    } else if (event.key === 'End') {
      next = 'en'
    } else {
      return
    }
    event.preventDefault()
    selected = next
    tabs[next]?.focus()
  }
</script>

<div>
  <div role="tablist" aria-label="Jazyk obsahu" class="flex border-b border-admin-control-border">
    {#each LANGUAGES as { code, label } (code)}
      <button
        bind:this={tabs[code]}
        type="button"
        role="tab"
        id="{id}-tab-{code}"
        aria-selected={selected === code}
        aria-controls="{id}-panel-{code}"
        tabindex={selected === code ? 0 : -1}
        class={[
          '-mb-px flex min-h-11 cursor-pointer flex-wrap items-center gap-x-2 gap-y-1 rounded-t-lg border-b-3 px-3 py-2.5 text-start font-semibold sm:px-4',
          selected === code
            ? 'border-admin-accent text-admin-accent'
            : 'border-transparent text-admin-canvas-fg hover:bg-admin-surface-hover',
        ]}
        onclick={() => (selected = code)}
        onkeydown={handle_keydown}
      >
        <span lang={code}>{label}</span>
        {#if code === 'en'}
          <TranslationStatusBadge state={translation} />
        {/if}
        {#if is_dirty[code]}
          <span class="text-sm leading-5 font-normal text-admin-canvas-muted">neuloženo</span>
        {/if}
      </button>
    {/each}
  </div>

  {#each LANGUAGES as { code } (code)}
    <div
      role="tabpanel"
      id="{id}-panel-{code}"
      aria-labelledby="{id}-tab-{code}"
      hidden={selected !== code}
      class="pt-6"
    >
      {@render (code === 'cs' ? czech : english)()}
    </div>
  {/each}
</div>
