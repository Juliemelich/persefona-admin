<script lang="ts">
  import { onMount, tick } from 'svelte'
  import type { Editor } from '@tiptap/core'
  import {
    RiBold,
    RiDoubleQuotesL,
    RiH2,
    RiH3,
    RiItalic,
    RiLink,
    RiListOrdered,
    RiListUnordered,
    RiParagraph,
    RiTextWrap,
  } from 'svelte-remixicon'
  import { create_about_editor } from '$lib/tiptap/about-editor'
  import { create_article_editor } from '$lib/tiptap/article-editor'
  import { create_list_editor } from '$lib/tiptap/list-editor'
  import { is_allowed_link_href } from '$lib/tiptap/links'
  import Button from './Button.svelte'
  import Input from './Input.svelte'
  import RichTextEditorButton from './RichTextEditorButton.svelte'

  let {
    id,
    label,
    profile = 'article',
    value = $bindable(),
    hint,
    lang,
    error = '',
    onupdate,
    onblur,
  }: {
    id: string
    label: string
    // The HTML contract profile, read once when the editor mounts. `about` offers only bold, italic
    // and links, which is all the "Kdo jsme" text may hold; `list` adds lists and line breaks.
    profile?: 'article' | 'about' | 'list'
    // Read once when the editor mounts; afterwards the editor owns the content and writes it back.
    value: string
    hint?: string
    // Language of the edited text when it is not Czech, for spell checking and screen readers.
    lang?: string
    error?: string
    onupdate?: (html: string) => void
    onblur?: () => void
  } = $props()

  const EDITORS = {
    article: create_article_editor,
    about: create_about_editor,
    list: create_list_editor,
  }

  const EMPTY_STATE = {
    block: 'paragraph' as 'paragraph' | 'h2' | 'h3' | 'other',
    bold: false,
    italic: false,
    bullet_list: false,
    ordered_list: false,
    blockquote: false,
    link: false,
  }

  let wrapper = $state<HTMLDivElement>()
  let element = $state<HTMLDivElement>()
  let editor = $state<Editor | null>(null)
  let active = $state({ ...EMPTY_STATE })

  let is_link_panel_open = $state(false)
  let link_href = $state('')
  let link_error = $state('')
  let link_input = $state<HTMLInputElement | null>(null)

  let label_id = $derived(`${id}-label`)
  let message_id = $derived(error || hint ? `${id}-message` : undefined)
  let link_panel_id = $derived(`${id}-link-panel`)

  function read_active_state(current: Editor) {
    active = {
      block: current.isActive('heading', { level: 2 })
        ? 'h2'
        : current.isActive('heading', { level: 3 })
          ? 'h3'
          : current.isActive('paragraph')
            ? 'paragraph'
            : 'other',
      bold: current.isActive('bold'),
      italic: current.isActive('italic'),
      bullet_list: current.isActive('bulletList'),
      ordered_list: current.isActive('orderedList'),
      blockquote: current.isActive('blockquote'),
      link: current.isActive('link'),
    }
  }

  // The editable element is a contenteditable div, so it gets its name, description and error state
  // through ARIA rather than a <label for>.
  function get_editor_attributes(): Record<string, string> {
    const attributes: Record<string, string> = {
      id,
      role: 'textbox',
      'aria-multiline': 'true',
      'aria-labelledby': label_id,
      class: 'rich-text-editor-content',
    }
    if (lang) {
      attributes.lang = lang
    }
    if (message_id) {
      attributes['aria-describedby'] = message_id
    }
    if (error) {
      attributes['aria-invalid'] = 'true'
    }
    return attributes
  }

  function set_block(block: 'paragraph' | 'h2' | 'h3') {
    const chain = editor!.chain().focus()
    if (block === 'paragraph') {
      chain.setParagraph().run()
    } else {
      chain.setHeading({ level: block === 'h2' ? 2 : 3 }).run()
    }
  }

  async function open_link_panel() {
    link_href = editor!.getAttributes('link').href ?? ''
    link_error = ''
    is_link_panel_open = true
    await tick()
    link_input?.focus()
  }

  function close_link_panel() {
    is_link_panel_open = false
    link_error = ''
    editor?.commands.focus()
  }

  function apply_link() {
    const href = link_href.trim()
    if (!is_allowed_link_href(href)) {
      link_error = 'Zadejte celou adresu začínající https://, http:// nebo mailto:.'
      link_input?.focus()
      return
    }

    const chain = editor!.chain().focus()
    if (editor!.state.selection.empty && !editor!.isActive('link')) {
      // With nothing selected the address itself becomes the link text.
      chain.insertContent({ type: 'text', text: href, marks: [{ type: 'link', attrs: { href } }] })
    } else {
      chain.extendMarkRange('link').setLink({ href })
    }
    chain.run()

    is_link_panel_open = false
    link_error = ''
  }

  function remove_link() {
    editor!.chain().focus().extendMarkRange('link').unsetLink().run()
    is_link_panel_open = false
    link_error = ''
  }

  function handle_link_keydown(event: KeyboardEvent) {
    // Enter would otherwise submit the article form around the editor.
    if (event.key === 'Enter') {
      event.preventDefault()
      apply_link()
    } else if (event.key === 'Escape') {
      event.preventDefault()
      close_link_panel()
    }
  }

  onMount(() => {
    const instance = EDITORS[profile]({
      element: element!,
      content: value,
      editorProps: { attributes: get_editor_attributes() },
      onTransaction: ({ editor: current }) => read_active_state(current),
      onUpdate: ({ editor: current }) => {
        value = current.getHTML()
        onupdate?.(value)
      },
      onBlur: ({ event }) => {
        // Moving to the toolbar or the link panel is still working on the content.
        if (wrapper?.contains(event.relatedTarget as globalThis.Node | null)) {
          return
        }
        onblur?.()
      },
    })
    // The stored HTML comes back in the editor's own serialization.
    value = instance.getHTML()
    read_active_state(instance)
    editor = instance

    return () => {
      instance.destroy()
      editor = null
    }
  })

  $effect(() => {
    const attributes = get_editor_attributes()
    editor?.setOptions({ editorProps: { attributes } })
  })
</script>

<div class="grid gap-1.5 text-start">
  <span id={label_id} class="label">{label}</span>

  <div
    bind:this={wrapper}
    class={[
      'rich-text-editor overflow-hidden rounded-lg border bg-admin-surface shadow-xs',
      error ? 'border-admin-error-border' : 'border-admin-control-border',
    ]}
  >
    <div
      role="toolbar"
      aria-label="Formátování textu"
      aria-controls={id}
      class="flex flex-wrap items-center gap-1 border-b border-admin-surface-border bg-admin-canvas p-1"
    >
      {#if editor && profile === 'article'}
        <RichTextEditorButton
          label="Odstavec"
          active={active.block === 'paragraph'}
          onclick={() => set_block('paragraph')}
        >
          <RiParagraph class="size-5" />
        </RichTextEditorButton>
        <RichTextEditorButton
          label="Nadpis"
          active={active.block === 'h2'}
          onclick={() => set_block('h2')}
        >
          <RiH2 class="size-5" />
        </RichTextEditorButton>
        <RichTextEditorButton
          label="Podnadpis"
          active={active.block === 'h3'}
          onclick={() => set_block('h3')}
        >
          <RiH3 class="size-5" />
        </RichTextEditorButton>

        <span class="mx-1 h-6 w-px bg-admin-surface-border" aria-hidden="true"></span>
      {/if}

      {#if editor}
        <RichTextEditorButton
          label="Tučně (Ctrl+B)"
          active={active.bold}
          onclick={() => editor!.chain().focus().toggleBold().run()}
        >
          <RiBold class="size-5" />
        </RichTextEditorButton>
        <RichTextEditorButton
          label="Kurzíva (Ctrl+I)"
          active={active.italic}
          onclick={() => editor!.chain().focus().toggleItalic().run()}
        >
          <RiItalic class="size-5" />
        </RichTextEditorButton>

        <span class="mx-1 h-6 w-px bg-admin-surface-border" aria-hidden="true"></span>
      {/if}

      {#if editor && profile !== 'about'}
        <RichTextEditorButton
          label="Odrážkový seznam"
          active={active.bullet_list}
          onclick={() => editor!.chain().focus().toggleBulletList().run()}
        >
          <RiListUnordered class="size-5" />
        </RichTextEditorButton>
        <RichTextEditorButton
          label="Číslovaný seznam"
          active={active.ordered_list}
          onclick={() => editor!.chain().focus().toggleOrderedList().run()}
        >
          <RiListOrdered class="size-5" />
        </RichTextEditorButton>
        {#if profile === 'article'}
          <RichTextEditorButton
            label="Citace"
            active={active.blockquote}
            onclick={() => editor!.chain().focus().toggleBlockquote().run()}
          >
            <RiDoubleQuotesL class="size-5" />
          </RichTextEditorButton>
        {/if}
        <RichTextEditorButton
          label="Zalomení řádku (Shift+Enter)"
          onclick={() => editor!.chain().focus().setHardBreak().run()}
        >
          <RiTextWrap class="size-5" />
        </RichTextEditorButton>

        <span class="mx-1 h-6 w-px bg-admin-surface-border" aria-hidden="true"></span>
      {/if}

      {#if editor}
        <RichTextEditorButton
          label="Odkaz"
          active={active.link}
          aria-expanded={is_link_panel_open}
          aria-controls={link_panel_id}
          onclick={() => (is_link_panel_open ? close_link_panel() : open_link_panel())}
        >
          <RiLink class="size-5" />
        </RichTextEditorButton>
      {/if}
    </div>

    {#if is_link_panel_open}
      <div
        id={link_panel_id}
        class="grid gap-3 border-b border-admin-surface-border bg-admin-canvas p-3 sm:flex sm:items-start"
      >
        <Input
          id="{id}-link-href"
          label="Adresa odkazu"
          class="flex-1"
          inputmode="url"
          autocomplete="off"
          spellcheck={false}
          placeholder="https://"
          hint="Povolené jsou adresy https://, http:// a mailto:."
          error={link_error}
          bind:value={link_href}
          bind:element={link_input}
          oninput={() => (link_error = '')}
          onkeydown={handle_link_keydown}
        />
        <div class="flex flex-wrap gap-2 sm:pt-6.5">
          <Button onclick={apply_link}>Použít</Button>
          {#if active.link}
            <Button variant="ghost" onclick={remove_link}>Odebrat odkaz</Button>
          {/if}
          <Button variant="ghost" onclick={close_link_panel}>Zrušit</Button>
        </div>
      </div>
    {/if}

    <div bind:this={element}></div>
  </div>

  {#if error}
    <p id={message_id} class="text-sm leading-5 text-admin-error">{error}</p>
  {:else if hint}
    <p id={message_id} class="text-sm leading-5 text-admin-canvas-muted">{hint}</p>
  {/if}
</div>

<style>
  .rich-text-editor :global(.rich-text-editor-content) {
    display: block;
    line-height: calc(var(--spacing) * 6);
    max-height: 70dvh;
    min-height: calc(var(--spacing) * 72);
    overflow-y: auto;
    padding: calc(var(--spacing) * 3) calc(var(--spacing) * 3.5);
    white-space: pre-wrap;
  }

  .rich-text-editor :global(.rich-text-editor-content:focus-visible) {
    outline-offset: -2px;
  }

  .rich-text-editor :global(.rich-text-editor-content > * + *) {
    margin-top: calc(var(--spacing) * 3);
  }

  .rich-text-editor :global(.rich-text-editor-content h2) {
    font-size: var(--text-2xl);
    font-weight: 600;
    line-height: calc(var(--spacing) * 8);
  }

  .rich-text-editor :global(.rich-text-editor-content h3) {
    font-size: var(--text-xl);
    font-weight: 600;
    line-height: calc(var(--spacing) * 7.5);
  }

  .rich-text-editor :global(.rich-text-editor-content :is(h2, h3):not(:first-child)) {
    margin-top: calc(var(--spacing) * 6);
  }

  .rich-text-editor :global(.rich-text-editor-content ul) {
    list-style-type: disc;
    padding-inline-start: calc(var(--spacing) * 6);
  }

  .rich-text-editor :global(.rich-text-editor-content ol) {
    list-style-type: decimal;
    padding-inline-start: calc(var(--spacing) * 6);
  }

  .rich-text-editor :global(.rich-text-editor-content blockquote) {
    border-inline-start: 4px solid var(--color-admin-surface-accent);
    color: var(--color-admin-canvas-muted);
    padding-inline-start: calc(var(--spacing) * 4);
  }

  .rich-text-editor :global(.rich-text-editor-content strong) {
    font-weight: 600;
  }

  .rich-text-editor :global(.rich-text-editor-content a) {
    color: var(--color-admin-accent);
    text-decoration: underline;
    text-underline-offset: 2px;
  }
</style>
