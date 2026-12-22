<script lang="ts">
  import { goto } from '$app/navigation'
  import { resolve } from '$app/paths'
  import CourseForm from '$lib/components/CourseForm.svelte'
  import PageHeader from '$lib/components/PageHeader.svelte'
  import { toast } from '$lib/toast.svelte'
  import type { AdminCourse } from '../../../types/course'

  // The new course opens for editing in place of this page, so going back does not create another.
  async function open_created(course: AdminCourse) {
    toast.success(
      course.status === 'published' ? 'Kurz byl vytvořen a publikován.' : 'Koncept byl vytvořen.'
    )
    await goto(resolve('/courses/[id]', { id: course.id }), { replaceState: true })
  }

  // Reachable once a draft created here failed to publish and the form edits it in place.
  async function open_list() {
    await goto(resolve('/courses'))
  }
</script>

<svelte:head>
  <title>Nový kurz | Persefona administrace</title>
</svelte:head>

<div class="mx-auto grid max-w-4xl gap-8 px-4 py-8 md:px-8">
  <PageHeader
    title="Nový kurz"
    description="Kurz uložte jako koncept, nebo ho rovnou publikujte. Nový kurz se na webu zařadí na konec seznamu."
    back={{ href: '/courses', label: 'Zpět na kurzy' }}
  />

  <CourseForm course={null} oncreated={open_created} ondeleted={open_list} />
</div>
