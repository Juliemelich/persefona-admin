<script lang="ts">
  import { RiUploadCloud2Line } from 'svelte-remixicon'
  import type { UploadProgress } from '$lib/api/fetch'
  import Spinner from './Spinner.svelte'

  // A drop zone with a file picker for one file. It only hands the file over: the parent sends it
  // through `api_upload` (cookies, never a token) and passes the progress back. Type and size are
  // checked here only to warn early; the API decides, so a file that fails them is still handed
  // over.
  let {
    id,
    label,
    button_label,
    accept,
    accept_label,
    max_bytes,
    hint,
    disabled = false,
    is_uploading = false,
    progress = null,
    input = $bindable(null),
    onselect,
  }: {
    id: string
    label: string
    // „Vybrat fotku“, „Nahradit fotku“.
    button_label: string
    // MIME types offered by the picker.
    accept: string[]
    // The same types for people: „JPEG, PNG nebo WebP“.
    accept_label: string
    max_bytes: number
    hint?: string
    disabled?: boolean
    is_uploading?: boolean
    // Null while the browser does not know the size, or before the first progress event.
    progress?: UploadProgress | null
    input?: HTMLInputElement | null
    onselect: (file: File) => void
  } = $props()

  let is_dragging = $state(false)
  let file_note = $state('')

  let is_locked = $derived(disabled || is_uploading)
  let is_processing = $derived(progress !== null && progress.loaded >= progress.total)
  let max_megabytes = $derived(Math.floor(max_bytes / (1024 * 1024)))
  let described_by = $derived(
    [`${id}-types`, hint && `${id}-hint`, file_note && `${id}-note`].filter(Boolean).join(' ')
  )

  function check_file(file: File) {
    const notes: string[] = []
    if (file.type !== '' && !accept.includes(file.type)) {
      notes.push(`Soubor „${file.name}“ nevypadá jako ${accept_label}. Server ho nejspíš odmítne.`)
    }
    if (file.size > max_bytes) {
      notes.push(`Soubor je větší než ${max_megabytes} MB. Server ho nejspíš odmítne.`)
    }
    file_note = notes.join(' ')
  }

  function select(file: File | undefined) {
    if (!file || is_locked) {
      return
    }
    check_file(file)
    onselect(file)
  }

  function handle_change(event: Event & { currentTarget: HTMLInputElement }) {
    const file = event.currentTarget.files?.[0]
    // Cleared so that picking the same file again hands it over again.
    event.currentTarget.value = ''
    select(file)
  }

  function handle_drag_over(event: DragEvent) {
    event.preventDefault()
    if (event.dataTransfer) {
      event.dataTransfer.dropEffect = is_locked ? 'none' : 'copy'
    }
    is_dragging = !is_locked
  }

  function handle_drop(event: DragEvent) {
    event.preventDefault()
    is_dragging = false
    select(event.dataTransfer?.files[0])
  }
</script>

<div class="grid min-w-0 gap-1.5" role="group" aria-labelledby="{id}-label">
  <p id="{id}-label" class="label">{label}</p>

  <!-- The drop zone is an extra for the mouse; the file picker inside it is the control that
    keyboard and screen reader users reach. -->
  <div
    role="presentation"
    class={[
      'grid justify-items-center gap-3 rounded-lg border border-dashed px-4 py-6 text-center transition-colors',
      is_dragging
        ? 'border-admin-accent bg-admin-surface-hover'
        : 'border-admin-control-border bg-admin-surface',
    ]}
    ondragenter={handle_drag_over}
    ondragover={handle_drag_over}
    ondragleave={() => (is_dragging = false)}
    ondrop={handle_drop}
  >
    <span class="text-admin-canvas-muted" aria-hidden="true">
      <RiUploadCloud2Line class="size-6" />
    </span>

    <label
      class="relative inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border border-admin-control-border bg-admin-surface px-4 py-2.5 leading-5 font-semibold text-admin-canvas-fg shadow-xs transition-colors hover:bg-admin-surface-hover has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-admin-focus has-disabled:cursor-not-allowed has-disabled:opacity-50"
    >
      {#if is_uploading}
        <Spinner class="size-4" />
      {/if}
      {button_label}
      <input
        bind:this={input}
        {id}
        type="file"
        class="sr-only"
        accept={accept.join(',')}
        aria-describedby={described_by}
        disabled={is_locked}
        onchange={handle_change}
      />
    </label>

    <p class="text-sm leading-5 text-admin-canvas-muted">
      <span class="hidden md:inline">nebo soubor přetáhněte sem. </span>
      <span id="{id}-types">{accept_label}, nejvýše {max_megabytes} MB.</span>
    </p>

    {#if is_uploading}
      {#if progress && !is_processing}
        <div class="flex w-full max-w-md items-center gap-3">
          <progress
            aria-label="Průběh nahrávání"
            class="h-2 w-full overflow-hidden rounded-full [&::-moz-progress-bar]:bg-admin-accent [&::-webkit-progress-bar]:bg-admin-surface-hover [&::-webkit-progress-value]:bg-admin-accent"
            max={progress.total}
            value={progress.loaded}
          ></progress>
          <span class="text-sm leading-5 text-admin-canvas-muted tabular-nums">
            {Math.floor((progress.loaded / progress.total) * 100)} %
          </span>
        </div>
      {:else}
        <!-- No value: the browser shows it as indeterminate while the size or the end is unknown. -->
        <progress
          aria-label="Průběh nahrávání"
          class="h-2 w-full max-w-md overflow-hidden rounded-full [&::-webkit-progress-bar]:bg-admin-surface-hover"
        ></progress>
      {/if}
    {/if}
  </div>

  {#if hint}
    <p id="{id}-hint" class="text-sm leading-5 text-admin-canvas-muted">{hint}</p>
  {/if}

  {#if file_note}
    <p id="{id}-note" class="text-sm leading-5 wrap-anywhere text-admin-canvas-fg">{file_note}</p>
  {/if}

  <!-- Present from the start, so each step is announced once; the percentage is left to the
    progress bar and is not read out on every progress event. -->
  <p aria-live="polite" class="text-sm leading-5 text-admin-canvas-muted">
    {#if is_uploading && is_processing}
      Zpracování souboru na serveru…
    {:else if is_uploading}
      Nahrávání souboru…
    {/if}
  </p>
</div>
