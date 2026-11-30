<script lang="ts">
  let { datetime, class: class_name }: { datetime: string; class?: string } = $props()

  // Shown in Prague time whatever the browser's zone is, the time the editors work in.
  const formatter = new Intl.DateTimeFormat('cs-CZ', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'Europe/Prague',
  })
</script>

<time {datetime} class="text-nowrap {class_name}">{formatter.format(new Date(datetime))}</time>
