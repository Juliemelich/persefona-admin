<script lang="ts">
  import { resolve } from '$app/paths'
  import { RiCheckLine, RiDeleteBinLine, RiEditBoxLine, RiEyeOffLine } from 'svelte-remixicon'
  import { COURSE_ACTION_LABELS, type CourseAction } from '$lib/courses/course-actions'
  import type { AdminCourse } from '../../types/course'
  import ArticleStatusBadge from './ArticleStatusBadge.svelte'
  import Button from './Button.svelte'
  import Datetime from './Datetime.svelte'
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

{#snippet action_button(action: CourseAction, course: AdminCourse, variant: 'ghost' | 'danger')}
  <Button
    {variant}
    size="icon"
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

<Table aria-labelledby={labelled_by}>
  {#snippet head()}
    <th scope="col" class="w-1">Pořadí</th>
    <th scope="col">Název</th>
    <th scope="col">Obor</th>
    <th scope="col">Stav</th>
    <th scope="col" class="text-nowrap">Naposledy upraveno</th>
    <th scope="col" class="w-1 text-end!">Akce</th>
  {/snippet}

  {#each courses as course, index (course.id)}
    <tr>
      <td class="text-end tabular-nums">{index + 1}.</td>
      <td class="min-w-60">
        <a
          href={resolve('/courses/[id]', { id: course.id })}
          class="rounded-md font-medium wrap-anywhere text-admin-canvas-fg underline-offset-4 hover:text-admin-accent hover:underline"
        >
          {course.title}
        </a>
      </td>
      <td class="min-w-40 wrap-anywhere">{course.field}</td>
      <td><ArticleStatusBadge status={course.status} /></td>
      <td><Datetime datetime={course.updated_at} /></td>
      <td class="text-end">
        <div class="flex flex-nowrap items-center justify-end gap-1">
          <a
            href={is_busy ? undefined : resolve('/courses/[id]', { id: course.id })}
            aria-disabled={is_busy}
            role={is_busy ? 'link' : undefined}
            tabindex={is_busy ? -1 : undefined}
            class={[
              'relative inline-flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-lg border transition-colors',
              'border-transparent bg-transparent text-admin-canvas-fg hover:bg-admin-surface-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-admin-accent',
              is_busy && 'cursor-not-allowed opacity-50',
            ]}
            title="Upravit"
            aria-label={`Upravit kurz ${course.title}`}
          >
            <RiEditBoxLine class="size-5" aria-hidden="true" />
          </a>
          {@render action_button(
            course.status === 'published' ? 'unpublish' : 'publish',
            course,
            'ghost'
          )}
          {@render action_button('delete', course, 'danger')}
        </div>
      </td>
    </tr>
  {:else}
    <tr>
      <td colspan={6} class="text-center">Zatím tu není žádný kurz.</td>
    </tr>
  {/each}
</Table>
