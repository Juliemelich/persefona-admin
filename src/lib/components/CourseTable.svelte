<script lang="ts">
  import { resolve } from '$app/paths'
  import { RiCheckLine, RiDeleteBinLine, RiEyeOffLine } from 'svelte-remixicon'
  import { COURSE_ACTION_LABELS, type CourseAction } from '$lib/courses/course-actions'
  import type { AdminCourse } from '../../types/course'
  import ArticleStatusBadge from './ArticleStatusBadge.svelte'
  import Button from './Button.svelte'
  import Datetime from './Datetime.svelte'
  import EditLink from './EditLink.svelte'
  import type { TableCellContext } from './table-columns'
  import Table from './Table.svelte'

  let {
    courses,
    is_busy = false,
    onaction,
    'aria-labelledby': labelled_by,
  }: {
    // In the order of the website.
    courses: AdminCourse[]
    // Disables every action while one is running.
    is_busy?: boolean
    onaction: (action: CourseAction, course: AdminCourse) => void
    'aria-labelledby'?: string
  } = $props()
</script>

{#snippet action_button(
  action: CourseAction,
  course: AdminCourse,
  variant: 'ghost' | 'danger',
  is_card: boolean
)}
  <Button
    {variant}
    size={is_card ? 'icon-touch' : 'icon'}
    disabled={is_busy}
    class="justify-center disabled:cursor-not-allowed disabled:opacity-50"
    title={COURSE_ACTION_LABELS[action]}
    aria-label={`${COURSE_ACTION_LABELS[action]} kurz ${course.title}`}
    onclick={() => onaction(action, course)}
  >
    {#if action === 'delete'}
      <RiDeleteBinLine class="size-5" aria-hidden="true" />
    {:else if action === 'unpublish'}
      <RiEyeOffLine class="size-5" aria-hidden="true" />
    {:else}
      <RiCheckLine class="size-5" aria-hidden="true" />
    {/if}
  </Button>
{/snippet}

{#snippet order_cell(_course: AdminCourse, { index }: TableCellContext)}
  {index + 1}.
{/snippet}

{#snippet title_cell(course: AdminCourse)}
  <a
    href={resolve('/courses/[id]', { id: course.id })}
    class="rounded-md font-medium wrap-anywhere text-admin-canvas-fg underline-offset-4 hover:text-admin-accent hover:underline"
  >
    {course.title}
  </a>
{/snippet}

{#snippet field_cell(course: AdminCourse)}
  {course.field}
{/snippet}

{#snippet status_cell(course: AdminCourse)}
  <ArticleStatusBadge status={course.status} />
{/snippet}

{#snippet date_cell(course: AdminCourse)}
  <Datetime datetime={course.updated_at} />
{/snippet}

{#snippet actions_cell(course: AdminCourse, { is_card }: TableCellContext)}
  <EditLink
    href={resolve('/courses/[id]', { id: course.id })}
    label={`Upravit kurz ${course.title}`}
    is_touch={is_card}
    is_disabled={is_busy}
  />
  {@render action_button(
    course.status === 'published' ? 'unpublish' : 'publish',
    course,
    'ghost',
    is_card
  )}
  {@render action_button('delete', course, 'danger', is_card)}
{/snippet}

<Table
  rows={courses}
  get_key={(course) => course.id}
  columns={[
    {
      label: 'Pořadí',
      cell: order_cell,
      card: 'field',
      class: 'text-end tabular-nums',
      head_class: 'w-1',
    },
    { label: 'Název', cell: title_cell, card: 'title', class: 'min-w-60' },
    { label: 'Obor', cell: field_cell, card: 'field', class: 'min-w-40 wrap-anywhere' },
    { label: 'Stav', cell: status_cell, card: 'status' },
    { label: 'Naposledy upraveno', cell: date_cell, card: 'field', head_class: 'text-nowrap' },
    { label: 'Akce', cell: actions_cell, card: 'actions' },
  ]}
  empty_text="Zatím tu není žádný kurz."
  aria-labelledby={labelled_by}
/>
