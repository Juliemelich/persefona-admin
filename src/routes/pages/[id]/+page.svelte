<script lang="ts">
  import { tick } from 'svelte'
  import { env } from '$env/dynamic/public'
  import { goto } from '$app/navigation'
  import { resolve } from '$app/paths'
  import { RiExternalLinkLine } from 'svelte-remixicon'
  import { get_documents } from '$lib/api/documents'
  import {
    delete_page,
    get_page,
    publish_page,
    put_page_documents,
    unpublish_page,
  } from '$lib/api/pages'
  import Alert from '$lib/components/Alert.svelte'
  import ArticleStatusBadge from '$lib/components/ArticleStatusBadge.svelte'
  import Button from '$lib/components/Button.svelte'
  import Card from '$lib/components/Card.svelte'
  import CardTitle from '$lib/components/CardTitle.svelte'
  import ConfirmDialog from '$lib/components/ConfirmDialog.svelte'
  import LinkedItemsEditor from '$lib/components/LinkedItemsEditor.svelte'
  import PageForm from '$lib/components/PageForm.svelte'
  import PageHeader from '$lib/components/PageHeader.svelte'
  import Skeleton from '$lib/components/Skeleton.svelte'
  import Spinner from '$lib/components/Spinner.svelte'
  import { Confirmation } from '$lib/confirmation.svelte'
  import { ApiError } from '$lib/errors'
  import {
    PAGE_ACTION_DONE,
    PAGE_ACTION_ERROR_TITLES,
    PAGE_ACTION_LABELS,
    SYSTEM_PAGE_NOTES,
    get_page_confirmation,
    get_page_path,
    get_publish_block,
    type PageAction,
  } from '$lib/pages/page-form'
  import { get_page_action_error } from '$lib/pages/page-messages'
  import {
    MAX_PAGE_DOCUMENTS,
    format_placements,
    to_linked_item,
    type LinkedItem,
  } from '$lib/pages/placements'
  import { toast } from '$lib/toast.svelte'
  import type { AdminDocument, AdminPage } from '../../../types/page'
  import type { PageProps } from './$types'

  let { params }: PageProps = $props()

  // The links to the website are left out when its origin is not configured.
  const WEB_ORIGIN = env.PUBLIC_WEB_BASE_URL?.replace(/\/+$/, '')
  const ACTION_REQUESTS: Record<PageAction, (id: string) => Promise<{ data: AdminPage } | void>> = {
    publish: publish_page,
    unpublish: unpublish_page,
    delete: delete_page,
  }

  let page = $state<AdminPage | null>(null)
  let is_loading = $state(true)
  let loading_error = $state('')

  let documents = $state<AdminDocument[]>([])
  let documents_state = $state<'loading' | 'ok' | 'error'>('loading')

  let is_form_dirty = $state(false)
  let is_form_saving = $state(false)
  let is_list_saving = $state(false)
  let pending_action = $state<PageAction | null>(null)
  let action_error = $state<{ title: string; text: string } | null>(null)
  let publish_button = $state<HTMLButtonElement | null>(null)
  let unpublish_button = $state<HTMLButtonElement | null>(null)

  const confirmation = new Confirmation()

  let is_busy = $derived(is_form_saving || is_list_saving || pending_action !== null)
  let path = $derived(page ? get_page_path(page) : '')
  let attachments = $derived(page?.documents.map((item) => to_linked_item('document', item)) ?? [])
  let options = $derived(documents.map((item) => to_linked_item('document', item)))
  let publish_block = $derived.by(() => {
    if (page === null || page.status === 'published') {
      return ''
    }
    return is_form_dirty
      ? 'Publikovat půjde, až uložíte změny textu.'
      : get_publish_block({ ...page, effective_on: page.effective_on ?? '' })
  })
  let delete_block = $derived(
    page === null
      ? ''
      : page.system_key !== null
        ? 'Tuto stránku web potřebuje, smazat ji nejde.'
        : page.placements.length > 0
          ? 'Smazat půjde, až stránku odeberete ze všech seznamů v části Umístění.'
          : ''
  )

  $effect(() => {
    const abort_controller = new AbortController()
    const { signal } = abort_controller
    page = null
    is_loading = true
    loading_error = ''
    get_page(params.id, signal).then(
      ({ data }) => {
        page = data
        is_loading = false
      },
      (error) => {
        if (signal.aborted) {
          return
        }
        console.error(error)
        // 400 is an id that is not a number, which cannot be a page either.
        loading_error =
          error instanceof ApiError && (error.status === 404 || error.status === 400)
            ? 'Stránka nebyla nalezena. Mohla být smazána, nebo je odkaz chybný.'
            : 'Stránku se nepodařilo načíst. Zkuste to znovu. Pokud se chyba opakuje, kontaktujte správce.'
        is_loading = false
      }
    )
    get_documents(signal).then(
      ({ data }) => {
        documents = data
        documents_state = 'ok'
      },
      (error) => {
        if (!signal.aborted) {
          console.error(error)
          documents_state = 'error'
        }
      }
    )
    return () => abort_controller.abort()
  })

  function handle_saved(data: AdminPage) {
    page = data
    action_error = null
    toast.success(
      data.status === 'published'
        ? 'Stránka byla uložena. Na webu je změna vidět hned.'
        : 'Koncept byl uložen.'
    )
  }

  async function save_documents(items: LinkedItem[]) {
    const { data } = await put_page_documents(page!.id, {
      document_ids: items.map(({ record_id }) => record_id),
    })
    // Unsaved edits of the text stay in the form, which reads its texts only once.
    page = data
    toast.success(
      data.status === 'published'
        ? 'Přílohy byly uloženy. Na webu je změna vidět hned.'
        : 'Přílohy byly uloženy.'
    )
    return data.documents.map((item) => to_linked_item('document', item))
  }

  async function handle_action(action: PageAction) {
    if (is_busy || page === null) {
      return
    }
    const request = get_page_confirmation(action, page)
    if (request !== null && !(await confirmation.ask(request))) {
      return
    }
    // Another action may have started while the question was open.
    if (is_busy || page === null) {
      return
    }

    action_error = null
    pending_action = action
    let result: { data: AdminPage } | void
    try {
      result = await ACTION_REQUESTS[action](page.id)
    } catch (error) {
      console.error(error)
      action_error = {
        title: PAGE_ACTION_ERROR_TITLES[action],
        text: get_page_action_error(error),
      }
      pending_action = null
      return
    }

    toast.success(`${PAGE_ACTION_DONE[action]}.`)
    if (action === 'delete' || !result) {
      await goto(resolve('/pages'))
      return
    }
    page = result.data
    pending_action = null
    // The button that was pressed is replaced by its opposite; focus follows it.
    await tick()
    ;(action === 'publish' ? unpublish_button : publish_button)?.focus()
  }
</script>

<svelte:head>
  <title>{page ? page.title : 'Upravit stránku'} | Persefona administrace</title>
</svelte:head>

<div class="mx-auto grid max-w-4xl grid-cols-1 gap-8 px-4 py-8 md:px-8">
  <PageHeader
    title={page ? page.title : 'Upravit stránku'}
    back={{ href: '/pages', label: 'Zpět na stránky' }}
  >
    {#snippet actions()}
      {#if WEB_ORIGIN && page?.status === 'published'}
        <!-- The public website is another origin, which resolve() does not cover. -->
        <!-- eslint-disable svelte/no-navigation-without-resolve -->
        <a
          href="{WEB_ORIGIN}{path}"
          target="_blank"
          rel="noopener"
          class="inline-flex min-h-11 items-center gap-2 rounded-lg px-1 leading-5 font-semibold text-admin-accent underline-offset-2 hover:underline"
        >
          Zobrazit na webu
          <span aria-hidden="true"><RiExternalLinkLine class="size-4" /></span>
          <span class="sr-only">(otevře se v novém panelu)</span>
        </a>
        <!-- eslint-enable svelte/no-navigation-without-resolve -->
      {/if}
    {/snippet}
  </PageHeader>

  {#if is_loading}
    <div class="grid gap-6">
      <p role="status" class="sr-only">Načítání stránky…</p>
      <Skeleton type="card" class="h-32" />
      <Skeleton type="card" class="h-96" />
      <Skeleton type="card" class="h-40" />
    </div>
  {:else if loading_error}
    <Alert title="Chyba" text={loading_error} />
  {:else if page}
    <Card>
      <dl class="grid gap-x-6 gap-y-3 text-sm leading-5 sm:grid-cols-[auto_1fr]">
        <dt class="font-medium">Adresa na webu</dt>
        <dd class="grid gap-1">
          <code class="font-mono text-xs break-all">{path}</code>
          <span class="text-admin-canvas-muted">
            {page.system_key
              ? SYSTEM_PAGE_NOTES[page.system_key]
              : 'Vzniká z názvu. Po prvním publikování se už nemění.'}
          </span>
        </dd>
        <dt class="font-medium">Umístění</dt>
        <dd class="grid gap-1">
          {#if page.placements.length > 0}
            <span>{format_placements(page.placements)}</span>
          {:else}
            <span class="text-admin-canvas-muted">
              Nikde. Odkaz na stránku přidáte v části Umístění.
            </span>
          {/if}
          <a
            href={resolve('/placements')}
            class="w-fit rounded-md font-semibold text-admin-accent underline-offset-2 hover:underline"
          >
            Upravit umístění
          </a>
        </dd>
      </dl>
    </Card>

    {#key page.id}
      <PageForm
        {page}
        disabled={is_list_saving || pending_action !== null}
        ondirtychange={(is_dirty) => (is_form_dirty = is_dirty)}
        bind:is_saving={is_form_saving}
        onsaved={handle_saved}
      />

      <LinkedItemsEditor
        id="page-documents"
        title="Přílohy"
        description="Dokumenty PDF pod textem stránky, v tomto pořadí. Nejdřív je nahrajte v části Dokumenty."
        saved={attachments}
        {options}
        options_state={documents_state}
        max_items={MAX_PAGE_DOCUMENTS}
        add_label="Přidat dokument"
        empty_text="Stránka zatím nemá žádnou přílohu."
        is_public={page.status === 'published'}
        disabled={is_form_saving || pending_action !== null}
        bind:is_saving={is_list_saving}
        onsave={save_documents}
      />
    {/key}

    <Card element="section" class="grid gap-5" aria-labelledby="page-publish-heading">
      <CardTitle id="page-publish-heading">Zveřejnění</CardTitle>

      <div class="flex flex-wrap items-center gap-3">
        <ArticleStatusBadge status={page.status} />
        <p class="leading-6 text-admin-canvas-muted">
          {#if page.status === 'draft'}
            Koncept. Na webu není vidět.
          {:else if page.placements.length > 0}
            Stránka je na webu.
          {:else}
            Stránka je na webu, ale žádný seznam na ni neodkazuje.
          {/if}
        </p>
      </div>

      {#if action_error}
        <Alert title={action_error.title} text={action_error.text} />
      {/if}

      <div class="flex flex-wrap items-center gap-4">
        {#if page.status === 'published'}
          <Button
            bind:element={unpublish_button}
            variant="secondary"
            disabled={is_busy}
            aria-busy={pending_action === 'unpublish'}
            class="disabled:cursor-not-allowed disabled:opacity-50"
            onclick={() => handle_action('unpublish')}
          >
            {#if pending_action === 'unpublish'}
              <Spinner class="size-4" />
            {/if}
            {PAGE_ACTION_LABELS.unpublish}
          </Button>
        {:else}
          <Button
            bind:element={publish_button}
            disabled={is_busy || publish_block !== ''}
            aria-busy={pending_action === 'publish'}
            aria-describedby={publish_block ? 'page-publish-block' : undefined}
            class="disabled:cursor-not-allowed disabled:opacity-50"
            onclick={() => handle_action('publish')}
          >
            {#if pending_action === 'publish'}
              <Spinner class="size-4" />
            {/if}
            {PAGE_ACTION_LABELS.publish}
          </Button>
        {/if}

        <Button
          variant="danger"
          disabled={is_busy || delete_block !== ''}
          aria-busy={pending_action === 'delete'}
          aria-describedby={delete_block ? 'page-delete-block' : undefined}
          class="disabled:cursor-not-allowed disabled:opacity-50"
          onclick={() => handle_action('delete')}
        >
          {#if pending_action === 'delete'}
            <Spinner class="size-4" />
          {/if}
          {PAGE_ACTION_LABELS.delete}
        </Button>
      </div>

      {#if publish_block || delete_block}
        <div class="-mt-2 grid gap-1 text-sm leading-5 text-admin-canvas-muted">
          {#if publish_block}
            <p id="page-publish-block">{publish_block}</p>
          {/if}
          {#if delete_block}
            <p id="page-delete-block">{delete_block}</p>
          {/if}
        </div>
      {/if}
    </Card>
  {/if}
</div>

<ConfirmDialog {confirmation} />
