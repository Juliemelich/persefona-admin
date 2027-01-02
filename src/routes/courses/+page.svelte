<script lang="ts">
  import { onMount, tick } from 'svelte'
  import { resolve } from '$app/paths'
  import { RiAddLine, RiArrowUpDownLine } from 'svelte-remixicon'
  import {
    delete_course,
    get_all_courses,
    publish_course,
    put_course_order,
    unpublish_course,
  } from '$lib/api/courses'
  import {
    COURSE_ACTION_DONE,
    COURSE_ACTION_ERROR_TITLES,
    COURSE_ACTION_PROGRESS,
    get_course_action_error_message,
    get_course_confirmation,
    get_order_error_message,
    is_outdated_order_error,
    type CourseAction,
  } from '$lib/courses/course-actions'
  import Alert from '$lib/components/Alert.svelte'
  import ArticleStatusBadge from '$lib/components/ArticleStatusBadge.svelte'
  import Button from '$lib/components/Button.svelte'
  import Card from '$lib/components/Card.svelte'
  import ConfirmDialog from '$lib/components/ConfirmDialog.svelte'
  import CourseTable from '$lib/components/CourseTable.svelte'
  import LeaveGuard from '$lib/components/LeaveGuard.svelte'
  import OrderList from '$lib/components/OrderList.svelte'
  import PageHeader from '$lib/components/PageHeader.svelte'
  import Skeleton from '$lib/components/Skeleton.svelte'
  import Spinner from '$lib/components/Spinner.svelte'
  import { Confirmation } from '$lib/confirmation.svelte'
  import { ApiValidationError } from '$lib/errors'
  import { has_marker_error } from '$lib/translation/translation'
  import { toast } from '$lib/toast.svelte'
  import type { AdminCourse } from '../../types/course'

  const ACTION_REQUESTS: Record<CourseAction, (id: string) => Promise<unknown>> = {
    publish: publish_course,
    unpublish: unpublish_course,
    delete: delete_course,
  }

  // Aborted when the page goes away, which stops any load still paging.
  const page_abort_controller = new AbortController()

  let courses = $state<AdminCourse[]>([])
  let is_loading = $state(true)
  let has_loading_failed = $state(false)

  let pending_action = $state<CourseAction | 'order' | null>(null)
  let action_error = $state<{ title: string; text: string } | null>(null)

  // While the order is edited, the list shows `ordered` in place of the table; nothing is saved
  // until „Uložit pořadí“.
  let is_ordering = $state(false)
  let ordered = $state<AdminCourse[]>([])
  let order_button = $state<HTMLButtonElement | null>(null)

  const confirmation = new Confirmation()

  let is_order_changed = $derived(
    ordered.map(({ id }) => id).join() !== courses.map(({ id }) => id).join()
  )

  // Resolves whether the list was replaced.
  async function fetch_courses() {
    try {
      courses = await get_all_courses(page_abort_controller.signal)
      return true
    } catch (error) {
      if (!page_abort_controller.signal.aborted) {
        console.error(error)
      }
      return false
    }
  }

  // Every successful action reloads the list, so rows show the server's state rather than a local
  // guess.
  async function handle_action(action: CourseAction, course: AdminCourse) {
    if (pending_action !== null) {
      return
    }

    const request = get_course_confirmation(action, course.title)
    if (request !== null && !(await confirmation.ask(request))) {
      return
    }
    // Another action may have started while the question was open.
    if (pending_action !== null) {
      return
    }

    action_error = null
    pending_action = action

    try {
      await ACTION_REQUESTS[action](course.id)
    } catch (error) {
      console.error(error)
      action_error = {
        title: COURSE_ACTION_ERROR_TITLES[action],
        text:
          action === 'publish' && error instanceof ApiValidationError && !has_marker_error(error)
            ? 'Kurzu chybí povinný obsah. Otevřete ho, doplňte zvýrazněná pole a zveřejněte ho z formuláře.'
            : get_course_action_error_message(action, error),
      }
      pending_action = null
      return
    }

    if (await fetch_courses()) {
      toast.success(`${COURSE_ACTION_DONE[action]}.`)
    } else {
      action_error = {
        title: 'Seznam není aktuální',
        text: `${COURSE_ACTION_DONE[action]}, ale seznam kurzů se nepodařilo obnovit. Obnovte stránku.`,
      }
    }
    pending_action = null
  }

  async function start_ordering() {
    action_error = null
    ordered = [...courses]
    is_ordering = true
    await tick()
    document.getElementById('order-heading')?.focus()
  }

  async function stop_ordering() {
    is_ordering = false
    await tick()
    order_button?.focus()
  }

  async function save_order() {
    if (pending_action !== null || !is_order_changed) {
      return
    }

    action_error = null
    pending_action = 'order'

    try {
      const { data } = await put_course_order(ordered.map(({ id }) => id))
      courses = data
      toast.success('Pořadí kurzů bylo uloženo.')
      pending_action = null
      await stop_ordering()
    } catch (error) {
      console.error(error)
      // A course was added or deleted meanwhile: the list here is reloaded, and the order starts
      // again from the server's.
      if (is_outdated_order_error(error) && (await fetch_courses())) {
        ordered = [...courses]
      }
      action_error = { title: 'Pořadí se nepodařilo uložit', text: get_order_error_message(error) }
      pending_action = null
    }
  }

  onMount(() => {
    fetch_courses().then((is_loaded) => {
      if (page_abort_controller.signal.aborted) {
        return
      }
      has_loading_failed = !is_loaded
      is_loading = false
    })

    return () => {
      page_abort_controller.abort()
    }
  })
</script>

<svelte:head>
  <title>Kurzy | Persefona administrace</title>
</svelte:head>

<div class="mx-auto grid max-w-7xl gap-8 px-4 py-8 md:px-8">
  <PageHeader
    title="Kurzy"
    description="Kurzy na stránce Vzdělávání. V tomto pořadí je web ukazuje."
  >
    {#snippet actions()}
      {#if !is_loading && !has_loading_failed && courses.length > 1 && !is_ordering}
        <Button
          bind:element={order_button}
          variant="secondary"
          disabled={pending_action !== null}
          class="disabled:cursor-not-allowed disabled:opacity-50"
          onclick={start_ordering}
        >
          <RiArrowUpDownLine class="size-5" aria-hidden="true" />
          Upravit pořadí
        </Button>
      {/if}
      <a
        href={resolve('/courses/new')}
        class="inline-flex min-h-11 items-center gap-2 rounded-lg border border-admin-btn bg-admin-btn px-4 py-2.5 leading-5 font-semibold text-admin-btn-fg shadow-xs transition-colors hover:border-admin-btn-hover hover:bg-admin-btn-hover hover:text-admin-btn-hover-fg"
      >
        <span aria-hidden="true"><RiAddLine class="size-5" /></span>
        Nový kurz
      </a>
    {/snippet}
  </PageHeader>

  {#if is_loading}
    <div class="grid gap-3">
      <p role="status" class="sr-only">Načítání kurzů…</p>
      <Skeleton class="h-7 w-40" />
      <Skeleton type="card" class="h-64" />
    </div>
  {:else if has_loading_failed}
    <Alert
      title="Chyba"
      text="Kurzy se nepodařilo načíst. Zkuste obnovit stránku. Pokud se chyba opakuje, kontaktujte správce."
    />
  {:else}
    {#if action_error}
      <Alert title={action_error.title} text={action_error.text} />
    {/if}

    {#if pending_action && pending_action !== 'order'}
      <p role="status" class="flex items-center gap-3 text-admin-canvas-muted">
        <Spinner class="size-5" />
        {COURSE_ACTION_PROGRESS[pending_action]}
      </p>
    {/if}

    {#if is_ordering}
      <Card element="section" class="grid gap-4" aria-labelledby="order-heading">
        <div class="grid gap-1">
          <h2 id="order-heading" tabindex="-1" class="text-lg leading-7 font-semibold">
            Pořadí kurzů
          </h2>
          <p id="order-hint" class="leading-6 text-admin-canvas-muted">
            Tlačítky se šipkami posuňte kurz výš nebo níž. Koncepty se na webu neukazují, po
            zveřejnění se zařadí na své místo.
          </p>
        </div>

        <OrderList
          id="course-order"
          bind:items={ordered}
          item_noun="Kurz"
          disabled={pending_action !== null}
          aria-labelledby="order-heading"
        >
          {#snippet details(course)}
            <span><ArticleStatusBadge status={course.status} /></span>
          {/snippet}
        </OrderList>

        <div class="flex flex-wrap items-center gap-4">
          <Button
            disabled={!is_order_changed || pending_action !== null}
            aria-busy={pending_action === 'order'}
            aria-describedby={is_order_changed ? undefined : 'order-unchanged'}
            class="disabled:cursor-not-allowed disabled:opacity-50"
            onclick={save_order}
          >
            {#if pending_action === 'order'}
              <Spinner class="size-4" />
            {/if}
            Uložit pořadí
          </Button>
          <Button
            variant="secondary"
            disabled={pending_action !== null}
            class="disabled:cursor-not-allowed disabled:opacity-50"
            onclick={stop_ordering}
          >
            Zrušit
          </Button>
          <p role="status" class="text-admin-canvas-muted">
            {#if pending_action === 'order'}
              Ukládání pořadí…
            {:else if !is_order_changed}
              <span id="order-unchanged">Pořadí je stejné jako uložené.</span>
            {/if}
          </p>
        </div>
      </Card>
    {:else}
      <section class="grid gap-3" aria-labelledby="courses-heading">
        <h2 id="courses-heading" class="text-xl leading-7.5 font-semibold">
          Všechny kurzy <span class="font-normal text-admin-canvas-muted">({courses.length})</span>
        </h2>
        <CourseTable
          {courses}
          is_busy={pending_action !== null}
          onaction={handle_action}
          aria-labelledby="courses-heading"
        />
      </section>
    {/if}
  {/if}
</div>

<ConfirmDialog {confirmation} />
<LeaveGuard is_dirty={is_ordering && is_order_changed} />
