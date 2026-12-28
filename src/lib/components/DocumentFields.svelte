<script lang="ts">
  import {
    DOCUMENT_LANGUAGES,
    MAX_DOCUMENT_TITLE,
    type DocumentFormData,
    type DocumentFormErrors,
  } from '$lib/pages/document-form'
  import Input from './Input.svelte'
  import Label from './Label.svelte'

  // The fields of a document, shared by the new one and its detail.
  let {
    form_data = $bindable(),
    errors,
    disabled = false,
    title_input = $bindable(null),
    onchange,
    onblur,
  }: {
    form_data: DocumentFormData
    errors: DocumentFormErrors
    disabled?: boolean
    title_input?: HTMLInputElement | null
    // Any edit, so the page can drop the server's errors.
    onchange?: () => void
    onblur?: () => void
  } = $props()
</script>

<Input
  id="document-title"
  label="Název"
  required
  autocomplete="off"
  hint="Text odkazu na webu. Podle něj se jmenuje i stažený soubor."
  max_length={MAX_DOCUMENT_TITLE}
  bind:value={form_data.title}
  bind:element={title_input}
  {disabled}
  error={errors.title}
  oninput={onchange}
  {onblur}
/>

<div class="grid gap-1.5">
  <Label for="document-language">Jazyk dokumentu</Label>
  <select
    id="document-language"
    bind:value={form_data.language}
    {disabled}
    aria-invalid={errors.language ? 'true' : undefined}
    aria-describedby="document-language-message"
    class="block w-full max-w-md min-w-0 rounded-lg border border-admin-control-border bg-admin-surface py-2.5 ps-3.5 pe-10 leading-6 text-admin-canvas-fg shadow-xs focus:border-admin-control-border focus:ring-0 disabled:cursor-not-allowed disabled:opacity-50"
    {onchange}
  >
    {#each DOCUMENT_LANGUAGES as { value, label } (value)}
      <option {value}>{label}</option>
    {/each}
  </select>
  <p
    id="document-language-message"
    class={['text-sm leading-5', errors.language ? 'text-admin-error' : 'text-admin-canvas-muted']}
  >
    {errors.language ?? 'Jazyk textu v PDF. U anglického dokumentu ho web uvede v odkazu.'}
  </p>
</div>
