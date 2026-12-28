<script lang="ts">
  import { create_about_editor } from '$lib/tiptap/about-editor'
  import { create_list_editor } from '$lib/tiptap/list-editor'

  // The Czech original next to a field of its translation, read-only.
  let {
    name,
    text = '',
    html,
    profile = 'about',
  }: {
    // The field it belongs to, for screen readers.
    name: string
    text?: string
    // Formatted text instead of a plain one, in the HTML contract profile of its field.
    html?: string
    profile?: 'about' | 'list'
  } = $props()

  // Goes through the editor's schema, so nothing outside the HTML contract gets into the page. Links
  // open in a new tab: following one here would throw away unsaved edits.
  function show_html(html: string) {
    return (element: HTMLElement) => {
      const create_editor = profile === 'list' ? create_list_editor : create_about_editor
      const editor = create_editor({ element: null, content: html })
      const template = document.createElement('template')
      template.innerHTML = editor.getHTML()
      editor.destroy()
      for (const link of template.content.querySelectorAll('a')) {
        link.target = '_blank'
        link.rel = 'noopener'
      }
      element.replaceChildren(template.content)
    }
  }
</script>

<div role="group" aria-label="Český originál: {name}" class="grid min-w-0 content-start gap-1.5">
  <p class="label" aria-hidden="true">Český originál</p>
  <div
    lang="cs"
    class="min-w-0 rounded-lg border border-admin-surface-border bg-admin-canvas px-3.5 py-2.5 leading-6 wrap-anywhere"
  >
    {#if html}
      <div
        class="grid gap-3 [&_a]:text-admin-accent [&_a]:underline [&_a]:underline-offset-2 [&_ol]:list-decimal [&_ol]:ps-6 [&_strong]:font-semibold [&_ul]:list-disc [&_ul]:ps-6"
        {@attach show_html(html)}
      ></div>
    {:else if text}
      <p class="whitespace-pre-line">{text}</p>
    {:else}
      <p class="text-admin-canvas-muted">V češtině není vyplněno.</p>
    {/if}
  </div>
</div>
