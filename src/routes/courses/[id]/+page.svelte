<script lang="ts">
  import { goto } from '$app/navigation'
  import { resolve } from '$app/paths'
  import { get_course } from '$lib/api/courses'
  import Alert from '$lib/components/Alert.svelte'
  import CourseForm from '$lib/components/CourseForm.svelte'
  import PageHeader from '$lib/components/PageHeader.svelte'
  import Skeleton from '$lib/components/Skeleton.svelte'
  import { ApiError } from '$lib/errors'
  import type { AdminCourse } from '../../../types/course'
  import type { PageProps } from './$types'

  let { params }: PageProps = $props()

  let course = $state<AdminCourse | null>(null)
  let is_loading = $state(true)
  let loading_error = $state('')

  async function fetch_course(id: string, abort_controller: AbortController) {
    course = null
    is_loading = true
    loading_error = ''

    try {
      const { data } = await get_course(id, abort_controller.signal)
      course = data
    } catch (error) {
      if (abort_controller.signal.aborted) {
        return
      }

      console.error(error)
      // 400 is an id that is not a number, which cannot be a course either.
      loading_error =
        error instanceof ApiError && (error.status === 404 || error.status === 400)
          ? 'Kurz nebyl nalezen. Mohl být smazán, nebo je odkaz chybný.'
          : 'Kurz se nepodařilo načíst. Zkuste obnovit stránku. Pokud se chyba opakuje, kontaktujte správce.'
    }

    is_loading = false
  }

  // The list page loads the courses afresh when it opens, so the deleted course is gone from it.
  async function open_list() {
    await goto(resolve('/courses'))
  }

  $effect(() => {
    const abort_controller = new AbortController()
    fetch_course(params.id, abort_controller)

    return () => {
      abort_controller.abort()
    }
  })
</script>

<svelte:head>
  <title>{course ? course.title : 'Upravit kurz'} | Persefona administrace</title>
</svelte:head>

<div class="mx-auto grid max-w-4xl gap-8 px-4 py-8 md:px-8">
  <PageHeader title="Upravit kurz" back={{ href: '/courses', label: 'Zpět na kurzy' }} />

  {#if is_loading}
    <div class="grid gap-6">
      <p role="status" class="sr-only">Načítání kurzu…</p>
      <Skeleton type="card" class="h-28" />
      <Skeleton type="card" class="h-96" />
      <Skeleton type="card" class="h-96" />
    </div>
  {:else if loading_error}
    <Alert title="Chyba" text={loading_error} />
  {:else if course}
    {#key course.id}
      <CourseForm {course} ondeleted={open_list} />
    {/key}
  {/if}
</div>
