<script lang="ts">
  import { RiErrorWarningLine } from 'svelte-remixicon'

  let { title, text, class: class_name }: { title: string; text: string; class?: string } = $props()
</script>

<div
  role="alert"
  class="flex gap-3 rounded-lg border border-admin-error-border bg-admin-error-surface px-4 py-3 text-start text-admin-error {class_name}"
>
  <span class="shrink-0 pt-0.5" aria-hidden="true">
    <RiErrorWarningLine class="size-5" />
  </span>
  <div class="grid gap-1">
    <p class="font-semibold">{title}</p>
    <p>{text}</p>
  </div>
</div>
