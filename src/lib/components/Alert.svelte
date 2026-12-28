<script lang="ts">
  import { RiErrorWarningLine } from 'svelte-remixicon'

  let {
    title,
    text,
    variant = 'error',
    class: class_name,
  }: {
    title: string
    text: string
    // An error interrupts the screen reader (`role="alert"`); a warning is something to check and is
    // announced politely (`role="status"`).
    variant?: 'error' | 'warning'
    class?: string
  } = $props()
</script>

<div
  role={variant === 'error' ? 'alert' : 'status'}
  class={[
    'flex gap-3 rounded-lg border px-4 py-3 text-start',
    variant === 'error'
      ? 'border-admin-error-border bg-admin-error-surface text-admin-error'
      : 'border-admin-warning-border bg-admin-warning-surface text-admin-canvas-fg',
    class_name,
  ]}
>
  <span
    class={['shrink-0 pt-0.5', variant === 'warning' && 'text-admin-warning-border']}
    aria-hidden="true"
  >
    <RiErrorWarningLine class="size-5" />
  </span>
  <div class="grid min-w-0 gap-1 wrap-anywhere">
    <p class="font-semibold">{title}</p>
    <p>{text}</p>
  </div>
</div>
