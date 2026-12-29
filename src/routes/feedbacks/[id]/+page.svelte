<script lang="ts">
  import { RiExternalLinkLine } from 'svelte-remixicon'
  import { env } from '$env/dynamic/public'
  import { get_feedback } from '$lib/api/feedbacks'
  import Alert from '$lib/components/Alert.svelte'
  import FeedbackForm from '$lib/components/FeedbackForm.svelte'
  import PageHeader from '$lib/components/PageHeader.svelte'
  import Skeleton from '$lib/components/Skeleton.svelte'
  import { ApiError } from '$lib/errors'
  import type { AdminCourseFeedback } from '../../../types/education'
  import type { PageProps } from './$types'

  let { params }: PageProps = $props()

  // The link to the website is left out when its origin is not configured.
  const WEB_ORIGIN = env.PUBLIC_WEB_BASE_URL?.replace(/\/+$/, '')

  let feedback = $state.raw<AdminCourseFeedback | null>(null)
  let loading_error = $state('')

  // Never the quote: the title of a page stays in the history of the browser after the consent is
  // withdrawn.
  let title = $derived(`Zpětná vazba č. ${params.id}`)

  $effect(() => {
    const abort_controller = new AbortController()
    const { signal } = abort_controller
    feedback = null
    loading_error = ''
    get_feedback(params.id, signal).then(
      ({ data }) => (feedback = data),
      (error) => {
        if (signal.aborted) {
          return
        }
        console.error(error)
        // 400 is an id that is not a number, which cannot be a feedback either.
        loading_error =
          error instanceof ApiError && (error.status === 404 || error.status === 400)
            ? 'Zpětná vazba nebyla nalezena. Mohla být smazána, nebo je odkaz chybný.'
            : 'Zpětnou vazbu se nepodařilo načíst. Zkuste to znovu. Pokud se chyba opakuje, kontaktujte správce.'
      }
    )
    return () => abort_controller.abort()
  })
</script>

<svelte:head>
  <title>{title} | Persefona administrace</title>
</svelte:head>

<div class="mx-auto grid max-w-4xl grid-cols-1 gap-8 px-4 py-8 md:px-8">
  <PageHeader {title} back={{ href: '/feedbacks', label: 'Zpět na zpětné vazby' }}>
    {#snippet actions()}
      {#if WEB_ORIGIN && feedback?.is_on_website}
        <!-- The public website is another origin, which resolve() does not cover. -->
        <!-- eslint-disable svelte/no-navigation-without-resolve -->
        <a
          href="{WEB_ORIGIN}/vzdelavani"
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

  {#if loading_error}
    <Alert title="Chyba" text={loading_error} />
  {:else if feedback}
    {#key feedback.id}
      <FeedbackForm {feedback} onfeedback={(saved) => (feedback = saved)} />
    {/key}
  {:else}
    <div class="grid gap-6">
      <p role="status" class="sr-only">Načítání zpětné vazby…</p>
      <Skeleton type="card" class="h-96" />
    </div>
  {/if}
</div>
