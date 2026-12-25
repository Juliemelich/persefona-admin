<script lang="ts">
  import { onMount } from 'svelte'
  import { resolve } from '$app/paths'
  import { RiAddLine, RiDeleteBinLine, RiEditBoxLine } from 'svelte-remixicon'
  import { delete_funder, get_funders } from '$lib/api/funders'
  import {
    FUNDER_IN_USE_HINT,
    get_funder_delete_confirmation,
    get_funder_delete_error_message,
  } from '$lib/support/funder-form'
  import Alert from '$lib/components/Alert.svelte'
  import Button from '$lib/components/Button.svelte'
  import ConfirmDialog from '$lib/components/ConfirmDialog.svelte'
  import PageHeader from '$lib/components/PageHeader.svelte'
  import Skeleton from '$lib/components/Skeleton.svelte'
  import Spinner from '$lib/components/Spinner.svelte'
  import Table from '$lib/components/Table.svelte'
  import { Confirmation } from '$lib/confirmation.svelte'
  import { toast } from '$lib/toast.svelte'
  import type { AdminFunder } from '../../types/support'

  const page_abort_controller = new AbortController()

  let funders = $state<AdminFunder[]>([])
  let is_loading = $state(true)
  let has_loading_failed = $state(false)
  let is_deleting = $state(false)
  let action_error = $state<{ title: string; text: string } | null>(null)

  const confirmation = new Confirmation()

  async function fetch_funders() {
    try {
      const { data } = await get_funders(page_abort_controller.signal)
      funders = data
      return true
    } catch (error) {
      if (!page_abort_controller.signal.aborted) {
        console.error(error)
      }
      return false
    }
  }

  async function handle_delete(funder: AdminFunder) {
    if (is_deleting || funder.project_count > 0) {
      return
    }
    if (!(await confirmation.ask(get_funder_delete_confirmation(funder.name))) || is_deleting) {
      return
    }

    action_error = null
    is_deleting = true
    try {
      await delete_funder(funder.id)
    } catch (error) {
      console.error(error)
      action_error = {
        title: 'Poskytovatele se nepodařilo smazat',
        text: get_funder_delete_error_message(error),
      }
      // A 409 means projects were added meanwhile; the reloaded count shows them.
      await fetch_funders()
      is_deleting = false
      return
    }

    if (await fetch_funders()) {
      toast.success('Poskytovatel byl smazán.')
    } else {
      action_error = {
        title: 'Seznam není aktuální',
        text: 'Poskytovatel byl smazán, ale seznam se nepodařilo obnovit. Obnovte stránku.',
      }
    }
    is_deleting = false
  }

  onMount(() => {
    fetch_funders().then((is_loaded) => {
      if (page_abort_controller.signal.aborted) {
        return
      }
      has_loading_failed = !is_loaded
      is_loading = false
    })
    return () => page_abort_controller.abort()
  })
</script>

<svelte:head>
  <title>Poskytovatelé | Persefona administrace</title>
</svelte:head>

<div class="mx-auto grid max-w-7xl gap-8 px-4 py-8 md:px-8">
  <PageHeader
    title="Poskytovatelé"
    description="Instituce, které projekty financují. Jejich jméno a logo web ukazuje u projektů na stránce Kdo jsme."
  >
    {#snippet actions()}
      <a
        href={resolve('/funders/new')}
        class="inline-flex min-h-11 items-center gap-2 rounded-lg border border-admin-btn bg-admin-btn px-4 py-2.5 leading-5 font-semibold text-admin-btn-fg shadow-xs transition-colors hover:border-admin-btn-hover hover:bg-admin-btn-hover hover:text-admin-btn-hover-fg"
      >
        <span aria-hidden="true"><RiAddLine class="size-5" /></span>
        Přidat poskytovatele
      </a>
    {/snippet}
  </PageHeader>

  {#if is_loading}
    <div class="grid gap-3">
      <p role="status" class="sr-only">Načítání poskytovatelů…</p>
      <Skeleton class="h-7 w-40" />
      <Skeleton type="card" class="h-64" />
    </div>
  {:else if has_loading_failed}
    <Alert
      title="Chyba"
      text="Poskytovatele se nepodařilo načíst. Zkuste obnovit stránku. Pokud se chyba opakuje, kontaktujte správce."
    />
  {:else}
    {#if action_error}
      <Alert title={action_error.title} text={action_error.text} />
    {/if}

    {#if is_deleting}
      <p role="status" class="flex items-center gap-3 text-admin-canvas-muted">
        <Spinner class="size-5" />
        Mazání…
      </p>
    {/if}

    <section class="grid gap-3" aria-labelledby="funders-heading">
      <h2 id="funders-heading" class="text-xl leading-7.5 font-semibold">
        Všichni poskytovatelé
        <span class="font-normal text-admin-canvas-muted">({funders.length})</span>
      </h2>
      <Table aria-labelledby="funders-heading">
        {#snippet head()}
          <th scope="col">Jméno</th>
          <th scope="col">Logo</th>
          <th scope="col">Projekty</th>
          <th scope="col" class="w-1 text-end!">Akce</th>
        {/snippet}

        {#each funders as funder (funder.id)}
          {@const is_in_use = funder.project_count > 0}
          <tr>
            <td class="min-w-48">
              <a
                href={resolve('/funders/[id]', { id: funder.id })}
                class="rounded-md font-medium wrap-anywhere text-admin-canvas-fg underline-offset-4 hover:text-admin-accent hover:underline"
              >
                {funder.name}
              </a>
            </td>
            <td>
              {#if funder.logo_url}
                <!-- The box of the website card, at half size, on its light ground. -->
                <span
                  class="flex h-12 w-24 items-center justify-center rounded-md border border-admin-surface-border bg-admin-canvas p-1"
                >
                  <img
                    src={funder.logo_url}
                    alt="Logo poskytovatele {funder.name}"
                    class="max-h-full max-w-full object-contain"
                    loading="lazy"
                  />
                </span>
              {:else}
                <span class="text-admin-canvas-muted">Bez loga</span>
              {/if}
            </td>
            <td class="tabular-nums">{funder.project_count}</td>
            <td class="text-end">
              <div class="flex flex-nowrap items-center justify-end gap-1">
                <a
                  href={resolve('/funders/[id]', { id: funder.id })}
                  class="relative inline-flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-transparent bg-transparent text-admin-canvas-fg transition-colors hover:bg-admin-surface-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-admin-accent"
                  title="Upravit"
                  aria-label="Upravit poskytovatele {funder.name}"
                >
                  <RiEditBoxLine class="size-5" aria-hidden="true" />
                </a>
                <Button
                  variant="danger"
                  size="icon"
                  disabled={is_deleting || is_in_use}
                  class="justify-center disabled:cursor-not-allowed disabled:opacity-50"
                  title={is_in_use ? FUNDER_IN_USE_HINT : 'Smazat'}
                  aria-label="Smazat poskytovatele {funder.name}"
                  aria-describedby={is_in_use ? 'funders-in-use-hint' : undefined}
                  onclick={() => handle_delete(funder)}
                >
                  <RiDeleteBinLine class="size-5" aria-hidden="true" />
                </Button>
              </div>
            </td>
          </tr>
        {:else}
          <tr>
            <td colspan={4} class="text-center">Zatím tu není žádný poskytovatel.</td>
          </tr>
        {/each}
      </Table>
      <p id="funders-in-use-hint" class="text-sm leading-5 text-admin-canvas-muted">
        Poskytovatele s projekty nejde smazat. {FUNDER_IN_USE_HINT}
      </p>
    </section>
  {/if}
</div>

<ConfirmDialog {confirmation} />
