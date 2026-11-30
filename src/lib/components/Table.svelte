<script lang="ts">
  import type { Snippet } from 'svelte'

  let {
    children,
    head,
    class: class_name,
    'aria-labelledby': labelled_by,
  }: {
    children: Snippet
    head: Snippet
    class?: string
    'aria-labelledby'?: string
  } = $props()
</script>

<div
  class="w-full overflow-hidden rounded-xl border border-admin-surface-border shadow-sm {class_name}"
>
  <div class="w-full overflow-x-auto">
    <table class="w-full" aria-labelledby={labelled_by}>
      <thead
        class="[&_th]:bg-admin-canvas [&_th]:px-4 [&_th]:py-3 [&_th]:text-start [&_th]:text-xs [&_th]:leading-4.5 [&_th]:font-medium [&_th]:text-admin-canvas-muted"
      >
        <tr>
          {@render head()}
        </tr>
      </thead>
      <tbody
        class="bg-admin-surface [&_td]:border-t [&_td]:border-admin-surface-border [&_td]:px-4 [&_td]:py-4 [&_td]:align-top [&_td]:text-sm [&_td]:leading-5 [&_td]:text-admin-canvas-muted"
      >
        {@render children()}
      </tbody>
    </table>
  </div>
</div>
