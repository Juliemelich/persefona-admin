<script lang="ts">
  import { tick } from 'svelte'
  import { resolve } from '$app/paths'
  import { RiAddLine } from 'svelte-remixicon'
  import {
    ACCEPTED_PDF_LABEL,
    ACCEPTED_PDF_TYPES,
    MAX_PDF_BYTES,
  } from '$lib/annual-reports/annual-report-form'
  import { MAX_DOCUMENT_TITLE } from '$lib/pages/document-form'
  import { MAX_PAGE_DOCUMENTS } from '$lib/pages/placements'
  import {
    create_attachment,
    rename_attachment,
    to_attachment,
    type Attachment,
  } from '$lib/pages/save-page'
  import type { AdminDocument } from '../../types/page'
  import Button from './Button.svelte'
  import Input from './Input.svelte'
  import Label from './Label.svelte'
  import OrderList from './OrderList.svelte'
  import PdfChecklist from './PdfChecklist.svelte'
  import UploadArea from './UploadArea.svelte'

  // The PDFs under the text of a page, in order: new ones picked right here, or documents that are
  // already in the admin. Nothing is sent before the page itself is saved.
  let {
    attachments = $bindable(),
    library,
    library_state,
    is_page_published,
    errors,
    onchange,
  }: {
    attachments: Attachment[]
    library: AdminDocument[]
    library_state: 'loading' | 'ok' | 'error'
    is_page_published: boolean
    // By the row's id.
    errors: Record<string, string>
    onchange: (id: string) => void
  } = $props()

  let selected_id = $state('')
  let announcement = $state('')
  let next_new_id = 1
  let file_input = $state<HTMLInputElement | null>(null)

  let is_full = $derived(attachments.length >= MAX_PAGE_DOCUMENTS)
  let has_new = $derived(attachments.some(({ added }) => added !== null))
  let available = $derived(
    library.filter(({ id }) => !attachments.some(({ document_id }) => document_id === id))
  )

  async function add_file(file: File) {
    if (is_full) {
      return
    }
    const attachment = create_attachment(`new-${next_new_id++}`, file)
    attachments = [...attachments, attachment]
    await tick()
    document.getElementById(`attachment-title-${attachment.id}`)?.focus()
  }

  function add_existing() {
    const item = available.find(({ id }) => id === selected_id)
    if (!item || is_full) {
      return
    }
    attachments = [...attachments, to_attachment(item)]
    selected_id = ''
    announcement = `${item.title}: přidáno mezi přílohy.`
  }

  async function remove(attachment: Attachment) {
    const index = attachments.findIndex(({ id }) => id === attachment.id)
    attachments = attachments.filter(({ id }) => id !== attachment.id)
    announcement = `${attachment.title}: odebráno z příloh.`
    onchange(attachment.id)
    await tick()
    // Focus moves to the neighbouring row, or to the file picker when none is left.
    const next = attachments[Math.min(index, attachments.length - 1)]
    const target = next ? document.getElementById(`attachment-remove-${next.id}`) : file_input
    target?.focus()
  }

  function rename(id: string, title: string) {
    attachments = attachments.map((item) =>
      item.id === id ? rename_attachment(item, title) : item
    )
    onchange(id)
  }
</script>

<div class="grid min-w-0 gap-4" role="group" aria-labelledby="attachments-heading">
  <div class="grid gap-1">
    <h2 id="attachments-heading" class="text-lg leading-7 font-semibold">Přílohy (nepovinné)</h2>
    <p class="text-sm leading-5 text-admin-canvas-muted">
      PDF k tisku, vyplnění nebo podpisu. Na webu budou pod textem v tomto pořadí.
    </p>
  </div>

  {#if attachments.length > 0}
    <OrderList
      id="attachment"
      bind:items={attachments}
      item_noun="Příloha"
      aria-labelledby="attachments-heading"
    >
      {#snippet details(item)}
        {#if item.added}
          <Input
            id="attachment-title-{item.id}"
            label="Název přílohy"
            required
            autocomplete="off"
            hint="Soubor {item.added.file_name}. Nahraje se, až stránku uložíte."
            class="wrap-anywhere"
            max_length={MAX_DOCUMENT_TITLE}
            value={item.added.title}
            error={errors[item.id]}
            oninput={(event) => rename(item.id, event.currentTarget.value)}
          />
        {:else}
          {#if item.status === 'draft'}
            <p class="text-sm leading-5">
              {is_page_published
                ? 'Koncept, na webu není vidět. Zveřejníte ho u dokumentu.'
                : 'Koncept. Zveřejní se spolu se stránkou.'}
            </p>
          {/if}
          {#if errors[item.id]}
            <p class="text-sm leading-5 text-admin-error">{errors[item.id]}</p>
          {/if}
        {/if}
        <div class="flex flex-wrap items-center gap-x-4 gap-y-1">
          <Button
            id="attachment-remove-{item.id}"
            variant="secondary"
            class="w-fit"
            aria-label="Odebrat přílohu: {item.title}"
            onclick={() => remove(item)}
          >
            Odebrat
          </Button>
          {#if !item.added && item.document_id}
            <a
              href={resolve('/documents/files/[id]', { id: item.document_id })}
              class="inline-flex min-h-11 items-center rounded-md font-semibold text-admin-accent underline-offset-2 hover:underline"
              aria-label="Upravit dokument: {item.title}"
            >
              Upravit dokument
            </a>
          {/if}
        </div>
      {/snippet}
    </OrderList>
  {/if}
  <p role="status" class="sr-only">{announcement}</p>

  {#if is_full}
    <p class="leading-6">Stránka může mít nejvýše {MAX_PAGE_DOCUMENTS} příloh.</p>
  {:else}
    {#if has_new}
      <PdfChecklist />
    {/if}
    <UploadArea
      id="attachment-file"
      label="Přidat nové PDF"
      button_label="Vybrat PDF"
      accept={ACCEPTED_PDF_TYPES}
      accept_label={ACCEPTED_PDF_LABEL}
      max_bytes={MAX_PDF_BYTES}
      hint="PDF bez hesla."
      bind:input={file_input}
      onselect={add_file}
    />

    {#if library_state === 'error'}
      <p class="text-sm leading-5">
        Dříve nahrané dokumenty se nepodařilo načíst. Obnovte stránku.
      </p>
    {:else if available.length > 0}
      <div class="grid gap-1.5">
        <Label for="attachment-existing">Nebo přidat dokument, který už v administraci je</Label>
        <div class="flex flex-wrap items-center gap-3">
          <select
            id="attachment-existing"
            bind:value={selected_id}
            class="block w-full max-w-md min-w-0 rounded-lg border border-admin-control-border bg-admin-surface py-2.5 ps-3.5 pe-10 leading-6 text-admin-canvas-fg shadow-xs focus:border-admin-control-border focus:ring-0"
          >
            <option value="">Vyberte dokument</option>
            {#each available as { id, title, status } (id)}
              <option value={id}>{title}{status === 'draft' ? ' (koncept)' : ''}</option>
            {/each}
          </select>
          <Button
            variant="secondary"
            disabled={selected_id === ''}
            class="disabled:cursor-not-allowed disabled:opacity-50"
            onclick={add_existing}
          >
            <span aria-hidden="true"><RiAddLine class="size-5" /></span>
            Přidat dokument
          </Button>
        </div>
      </div>
    {/if}
  {/if}
</div>
