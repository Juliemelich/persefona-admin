<script lang="ts">
  import { onDestroy, tick } from 'svelte'
  import { goto } from '$app/navigation'
  import { resolve } from '$app/paths'
  import type { UploadProgress } from '$lib/api/fetch'
  import {
    delete_funder,
    delete_funder_logo,
    get_funder,
    patch_funder,
    put_funder_logo,
  } from '$lib/api/funders'
  import {
    ACCEPTED_LOGO_LABEL,
    ACCEPTED_LOGO_TYPES,
    FUNDER_IN_USE_HINT,
    FUNDER_LIMITS,
    LOGO_HINT,
    MAX_LOGO_BYTES,
    get_funder_delete_confirmation,
    get_funder_delete_error_message,
    get_funder_error_message,
    get_funder_field_errors,
    get_logo_confirmation,
    get_logo_error_message,
    get_logo_warnings,
    is_funder_form_dirty,
    read_logo_size,
    to_funder_form_data,
    to_funder_request,
    validate_funder_form,
    type FunderFormData,
    type FunderFormErrors,
    type LogoWarning,
  } from '$lib/support/funder-form'
  import Alert from '$lib/components/Alert.svelte'
  import Button from '$lib/components/Button.svelte'
  import Card from '$lib/components/Card.svelte'
  import CardTitle from '$lib/components/CardTitle.svelte'
  import ConfirmDialog from '$lib/components/ConfirmDialog.svelte'
  import Input from '$lib/components/Input.svelte'
  import LeaveGuard from '$lib/components/LeaveGuard.svelte'
  import PageHeader from '$lib/components/PageHeader.svelte'
  import Skeleton from '$lib/components/Skeleton.svelte'
  import Spinner from '$lib/components/Spinner.svelte'
  import UploadArea from '$lib/components/UploadArea.svelte'
  import { Confirmation } from '$lib/confirmation.svelte'
  import { ApiError, ApiValidationError } from '$lib/errors'
  import { toast } from '$lib/toast.svelte'
  import type { AdminFunder } from '../../../types/support'
  import type { PageProps } from './$types'

  let { params }: PageProps = $props()

  let funder = $state<AdminFunder | null>(null)
  let is_loading = $state(true)
  let loading_error = $state('')

  let form_data = $state<FunderFormData>(to_funder_form_data(null))
  let touched = $state<Record<string, boolean>>({})
  let is_submitted = $state(false)
  let server_errors = $state<FunderFormErrors>({})
  let form_error = $state<{ title: string; text: string } | null>(null)

  let pending = $state<'save' | 'upload' | 'remove' | 'delete' | null>(null)
  let upload_progress = $state<UploadProgress | null>(null)
  let logo_error = $state<{ title: string; text: string } | null>(null)
  let logo_warnings = $state<LogoWarning[]>([])
  // A picked logo that could not be stored, kept so it can be sent again without picking it anew.
  let pending_file = $state<File | null>(null)
  let upload_abort_controller: AbortController | null = null
  let upload_input = $state<HTMLInputElement | null>(null)
  let delete_error = $state<{ title: string; text: string } | null>(null)

  const confirmation = new Confirmation()
  let guard = $state<LeaveGuard | null>(null)

  let is_busy = $derived(pending !== null)
  let is_dirty = $derived(is_funder_form_dirty(form_data, funder))
  let is_in_use = $derived((funder?.project_count ?? 0) > 0)
  let delete_note = $derived.by(() => {
    const count = funder?.project_count ?? 0
    if (count === 0) {
      return 'Poskytovatel nemá žádný projekt, takže ho jde smazat.'
    }
    const noun = count === 1 ? 'projekt' : count < 5 ? 'projekty' : 'projektů'
    return `Poskytovatel má ${count} ${noun}. ${FUNDER_IN_USE_HINT}`
  })
  let client_errors = $derived(validate_funder_form(form_data))
  let visible_errors = $derived.by(() => {
    const errors: FunderFormErrors = {}
    for (const [name, message] of Object.entries(client_errors)) {
      if (is_submitted || touched[name]) {
        errors[name as keyof FunderFormErrors] = message
      }
    }
    return { ...errors, ...server_errors }
  })

  async function fetch_funder(id: string, abort_controller: AbortController) {
    funder = null
    is_loading = true
    loading_error = ''
    try {
      const { data } = await get_funder(id, abort_controller.signal)
      funder = data
      form_data = to_funder_form_data(data)
    } catch (error) {
      if (abort_controller.signal.aborted) {
        return
      }
      console.error(error)
      loading_error =
        error instanceof ApiError && (error.status === 404 || error.status === 400)
          ? 'Poskytovatel nebyl nalezen. Mohl být smazán, nebo je odkaz chybný.'
          : 'Poskytovatele se nepodařilo načíst. Zkuste obnovit stránku. Pokud se chyba opakuje, kontaktujte správce.'
    }
    is_loading = false
  }

  $effect(() => {
    const abort_controller = new AbortController()
    fetch_funder(params.id, abort_controller)
    return () => abort_controller.abort()
  })

  onDestroy(() => {
    upload_abort_controller?.abort()
  })

  // The logo and the counts may change elsewhere; only the saved copy follows the server, so
  // unsaved edits stay in the form.
  function take_server_copy(data: AdminFunder) {
    funder = data
  }

  async function save(event: SubmitEvent) {
    event.preventDefault()
    if (is_busy || !is_dirty || funder === null) {
      return
    }
    is_submitted = true
    server_errors = {}
    if (Object.keys(client_errors).length > 0) {
      document.getElementById(`funder-${Object.keys(client_errors)[0].replace('_', '-')}`)?.focus()
      return
    }

    form_error = null
    pending = 'save'
    try {
      const { data } = await patch_funder(funder.id, to_funder_request(form_data))
      funder = data
      form_data = to_funder_form_data(data)
      touched = {}
      is_submitted = false
      toast.success(
        data.project_count > 0
          ? 'Poskytovatel byl uložen. U jeho projektů na webu je změna vidět hned.'
          : 'Poskytovatel byl uložen.'
      )
    } catch (error) {
      console.error(error)
      if (error instanceof ApiValidationError) {
        server_errors = get_funder_field_errors(error)
      }
      form_error = {
        title: 'Poskytovatele se nepodařilo uložit',
        text:
          error instanceof ApiValidationError
            ? 'Opravte označená pole a uložte znovu.'
            : get_funder_error_message(error),
      }
    }
    pending = null
  }

  // The logo is stored as soon as it is picked. The warnings are only advice: it is sent anyway.
  async function upload_logo(file: File) {
    if (is_busy || funder === null) {
      return
    }
    logo_error = null
    pending_file = null
    pending = 'upload'
    const size = await read_logo_size(file)
    logo_warnings = size ? get_logo_warnings(size) : []

    upload_progress = null
    const abort_controller = new AbortController()
    upload_abort_controller = abort_controller
    try {
      const { data } = await put_funder_logo(funder.id, file, {
        on_progress: (progress) => (upload_progress = progress),
        abort_signal: abort_controller.signal,
      })
      const was_replaced = funder.logo_url !== null
      take_server_copy(data)
      toast.success(was_replaced ? 'Logo bylo nahrazeno.' : 'Logo bylo nahráno.')
    } catch (error) {
      // Aborted only when the page goes away, so there is nothing left to tell.
      if (abort_controller.signal.aborted) {
        return
      }
      console.error(error)
      pending_file = file
      logo_warnings = []
      logo_error = {
        title: 'Logo se nepodařilo nahrát',
        text: get_logo_error_message('upload', error),
      }
    }
    upload_abort_controller = null
    upload_progress = null
    pending = null
  }

  async function remove_logo() {
    if (is_busy || funder?.logo_url == null) {
      return
    }
    if (!(await confirmation.ask(get_logo_confirmation(funder.name))) || is_busy) {
      return
    }
    logo_error = null
    pending = 'remove'
    try {
      const { data } = await delete_funder_logo(funder.id)
      take_server_copy(data)
      logo_warnings = []
      toast.success('Logo bylo odstraněno.')
    } catch (error) {
      console.error(error)
      logo_error = {
        title: 'Logo se nepodařilo odstranit',
        text: get_logo_error_message('remove', error),
      }
      pending = null
      return
    }
    pending = null
    // The remove button is gone with the logo, so focus moves to the control that adds one.
    await tick()
    upload_input?.focus()
  }

  async function remove_funder() {
    if (is_busy || funder === null || is_in_use) {
      return
    }
    if (!(await confirmation.ask(get_funder_delete_confirmation(funder.name))) || is_busy) {
      return
    }
    delete_error = null
    pending = 'delete'
    try {
      await delete_funder(funder.id)
    } catch (error) {
      console.error(error)
      delete_error = {
        title: 'Poskytovatele se nepodařilo smazat',
        text: get_funder_delete_error_message(error),
      }
      pending = null
      return
    }
    toast.success('Poskytovatel byl smazán.')
    guard?.allow()
    await goto(resolve('/funders'))
  }
</script>

<svelte:head>
  <title>{funder ? funder.name : 'Upravit poskytovatele'} | Persefona administrace</title>
</svelte:head>

<div class="mx-auto grid max-w-4xl gap-8 px-4 py-8 md:px-8">
  <PageHeader
    title={funder ? funder.name : 'Upravit poskytovatele'}
    back={{ href: '/funders', label: 'Zpět na poskytovatele' }}
  />

  {#if is_loading}
    <div class="grid gap-6">
      <p role="status" class="sr-only">Načítání poskytovatele…</p>
      <Skeleton type="card" class="h-64" />
      <Skeleton type="card" class="h-96" />
    </div>
  {:else if loading_error}
    <Alert title="Chyba" text={loading_error} />
  {:else if funder}
    <form class="contents" novalidate onsubmit={save}>
      <Card element="section" class="grid gap-5" aria-labelledby="funder-heading">
        <CardTitle id="funder-heading">Poskytovatel</CardTitle>

        <Input
          id="funder-name"
          label="Jméno"
          required
          autocomplete="off"
          hint="Celý název instituce. Na webu je nad názvem projektu a čtečky ho přečtou místo loga."
          max_length={FUNDER_LIMITS.name}
          bind:value={form_data.name}
          disabled={is_busy}
          error={visible_errors.name}
          oninput={() => (server_errors = { ...server_errors, name: undefined })}
          onblur={() => (touched.name = true)}
        />

        <Input
          id="funder-logo-alt"
          label="Alternativní text loga (nepovinné)"
          autocomplete="off"
          hint="Jen když logo říká víc než jméno, např. Evropská unie – Evropský sociální fond plus. Jinak čtečky přečtou jméno."
          max_length={FUNDER_LIMITS.logo_alt}
          bind:value={form_data.logo_alt}
          disabled={is_busy}
          error={visible_errors.logo_alt}
          oninput={() => (server_errors = { ...server_errors, logo_alt: undefined })}
          onblur={() => (touched.logo_alt = true)}
        />

        {#if form_error}
          <Alert title={form_error.title} text={form_error.text} />
        {/if}

        <div class="flex flex-wrap items-center gap-4">
          <Button
            type="submit"
            disabled={!is_dirty || is_busy}
            aria-busy={pending === 'save'}
            aria-describedby={is_dirty ? undefined : 'funder-save-hint'}
            class="disabled:cursor-not-allowed disabled:opacity-50"
          >
            {#if pending === 'save'}
              <Spinner class="size-4" />
            {/if}
            Uložit
          </Button>
          <p role="status" class="leading-6 text-admin-canvas-muted">
            {#if pending === 'save'}Ukládání…{/if}
          </p>
        </div>
        {#if !is_dirty}
          <p id="funder-save-hint" class="-mt-3 text-sm leading-5 text-admin-canvas-muted">
            Žádné neuložené změny.
          </p>
        {/if}
      </Card>
    </form>

    <Card element="section" class="grid gap-5" aria-labelledby="funder-logo-heading">
      <CardTitle id="funder-logo-heading">Logo</CardTitle>

      <p class="leading-6 text-admin-canvas-muted">
        Logo se uloží hned po výběru, bez tlačítka Uložit.
        {#if funder.project_count > 0}
          U projektů tohoto poskytovatele bude na webu vidět hned.
        {/if}
        Web ho ukáže v rámečku 190 × 96 px vedle projektu.
      </p>

      {#if funder.logo_url}
        <!--
          The same logo on white and on grey: a transparent logo with white or pale parts shows its
          real edges only on the darker ground. Both boxes have the website's proportions.
        -->
        <div class="grid gap-2">
          <p class="leading-6 font-semibold">Náhled</p>
          <div class="flex flex-wrap gap-4">
            <figure class="grid gap-1">
              <span
                class="flex h-24 w-47.5 items-center justify-center rounded-lg border border-admin-surface-border bg-admin-preview-light p-3"
              >
                <img
                  src={funder.logo_url}
                  alt="Logo poskytovatele {funder.name} na bílém podkladu"
                  class="max-h-full max-w-full object-contain"
                />
              </span>
              <figcaption class="text-sm leading-5 text-admin-canvas-muted">Na bílém</figcaption>
            </figure>
            <figure class="grid gap-1">
              <span
                class="flex h-24 w-47.5 items-center justify-center rounded-lg border border-admin-surface-border bg-admin-preview-dark p-3"
              >
                <img
                  src={funder.logo_url}
                  alt="Logo poskytovatele {funder.name} na šedém podkladu"
                  class="max-h-full max-w-full object-contain"
                />
              </span>
              <figcaption class="text-sm leading-5 text-admin-canvas-muted">Na šedém</figcaption>
            </figure>
          </div>
        </div>
      {:else}
        <p class="leading-6">Bez loga. Web místo něj u projektů ukáže jméno poskytovatele.</p>
      {/if}

      <UploadArea
        id="funder-logo-file"
        label={funder.logo_url ? 'Nahradit logo' : 'Nahrát logo'}
        button_label={funder.logo_url ? 'Vybrat jiné logo' : 'Vybrat logo'}
        accept={ACCEPTED_LOGO_TYPES}
        accept_label={ACCEPTED_LOGO_LABEL}
        max_bytes={MAX_LOGO_BYTES}
        hint={LOGO_HINT}
        disabled={is_busy}
        is_uploading={pending === 'upload'}
        progress={upload_progress}
        bind:input={upload_input}
        onselect={upload_logo}
      />

      {#if pending_file && pending === null}
        <div class="flex flex-wrap items-center gap-4">
          <p class="leading-6 wrap-anywhere">Vybraný soubor: {pending_file.name}</p>
          <Button
            variant="secondary"
            disabled={is_busy}
            class="disabled:cursor-not-allowed disabled:opacity-50"
            onclick={() => pending_file && upload_logo(pending_file)}
          >
            Nahrát vybrané logo znovu
          </Button>
        </div>
      {/if}

      {#if logo_error}
        <Alert title={logo_error.title} text={logo_error.text} />
      {/if}

      {#each logo_warnings as warning (warning.title)}
        <Alert variant="warning" title={warning.title} text={warning.text} />
      {/each}

      {#if funder.logo_url}
        <div>
          <Button
            variant="danger"
            disabled={is_busy}
            aria-busy={pending === 'remove'}
            class="disabled:cursor-not-allowed disabled:opacity-50"
            onclick={remove_logo}
          >
            {#if pending === 'remove'}
              <Spinner class="size-4" />
            {/if}
            Odstranit logo
          </Button>
        </div>
      {/if}

      <p aria-live="polite" class="sr-only">
        {#if pending === 'remove'}Odstraňování loga…{/if}
      </p>
    </Card>

    <Card element="section" class="grid gap-5" aria-labelledby="funder-delete-heading">
      <CardTitle id="funder-delete-heading">Smazání</CardTitle>

      <p class="leading-6 text-admin-canvas-muted">
        {delete_note}
      </p>

      {#if delete_error}
        <Alert title={delete_error.title} text={delete_error.text} />
      {/if}

      <div>
        <Button
          variant="danger"
          disabled={is_busy || is_in_use}
          aria-busy={pending === 'delete'}
          class="disabled:cursor-not-allowed disabled:opacity-50"
          onclick={remove_funder}
        >
          {#if pending === 'delete'}
            <Spinner class="size-4" />
          {/if}
          Smazat poskytovatele
        </Button>
      </div>
    </Card>
  {/if}
</div>

<ConfirmDialog {confirmation} />
<LeaveGuard
  bind:this={guard}
  is_dirty={(funder !== null && is_dirty) || pending_file !== null || pending === 'upload'}
/>
