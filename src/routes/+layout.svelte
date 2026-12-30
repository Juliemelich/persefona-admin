<script lang="ts">
  import '@fontsource-variable/inter'
  import '@fontsource-variable/source-serif-4/opsz.css'
  import '../app.css'
  import { goto, onNavigate } from '$app/navigation'
  import { resolve } from '$app/paths'
  import { page } from '$app/state'
  import { onMount, tick } from 'svelte'
  import { MediaQuery } from 'svelte/reactivity'
  import { post_logout } from '$lib/api/auth'
  import Alert from '$lib/components/Alert.svelte'
  import ConfirmDialog from '$lib/components/ConfirmDialog.svelte'
  import Logo from '$lib/components/Logo.svelte'
  import Sidebar from '$lib/components/Sidebar.svelte'
  import Toaster from '$lib/components/Toaster.svelte'
  import { Confirmation } from '$lib/confirmation.svelte'
  import { ApiError } from '$lib/errors'
  import { is_authenticated, user } from '$lib/stores/auth'
  import { has_unsaved_changes } from '$lib/unsaved-changes'
  import { RiMenuLine } from 'svelte-remixicon'

  let { children } = $props()

  let is_sidebar_open = $state(false)
  let menu_button = $state<HTMLButtonElement | null>(null)
  let sidebar_close_button = $state<HTMLButtonElement | null>(null)

  // Tailwind's lg breakpoint: from it on the sidebar is always shown beside the page.
  const is_wide = new MediaQuery('min-width: 64rem')
  // Below lg the sidebar slides over the page. Closed, it is off screen and out of the focus order;
  // open, it is the only part of the page that can be reached.
  let is_sidebar_inert = $derived(!is_wide.current && !is_sidebar_open)
  let is_page_inert = $derived(!is_wide.current && is_sidebar_open)
  // Signed out, only the login page is shown. A protected page would otherwise be mounted again
  // outside the shell when the session ends (logout or a failed refresh) before the navigation to
  // /login, and its load requests would hit the API without a session.
  let is_login_page = $derived(page.url.pathname === resolve('/login'))

  async function open_sidebar() {
    is_sidebar_open = true
    await tick()
    sidebar_close_button?.focus()
  }

  async function close_sidebar() {
    if (!is_sidebar_open) {
      return
    }
    is_sidebar_open = false
    // The menu button can take the focus only once the page is no longer inert.
    await tick()
    menu_button?.focus()
  }
  let is_logging_out = $state(false)
  let logout_error = $state('')
  const logout_confirmation = new Confirmation()

  function handle_keydown(event: KeyboardEvent) {
    if (event.key === 'Escape') {
      close_sidebar()
    }
  }

  onMount(() => {
    window.addEventListener('keydown', handle_keydown)
    return () => window.removeEventListener('keydown', handle_keydown)
  })

  // A navigation moves the focus to the new page itself, so it is not returned to the menu button.
  onNavigate(() => {
    is_sidebar_open = false
  })

  async function logout() {
    if (is_logging_out) {
      return
    }
    // Asked before the request: once the session is gone, the changes could not be saved any more.
    if (
      has_unsaved_changes() &&
      !(await logout_confirmation.ask({
        title: 'Odhlásit se bez uložení',
        text: 'Máte tu neuložené změny. Když se odhlásíte, přijdete o ně.',
        confirm_label: 'Odhlásit se bez uložení',
      }))
    ) {
      return
    }

    try {
      is_logging_out = true
      logout_error = ''
      await post_logout()
    } catch (error) {
      // 401 means the session has already ended, which is what logging out is after.
      if (!(error instanceof ApiError && error.status === 401)) {
        console.error(error)
        logout_error = 'Odhlášení se nezdařilo. Zkuste to prosím znovu.'
        is_logging_out = false
        return
      }
    }

    user.set(null)
    is_logging_out = false
    await goto(resolve('/login'))
  }
</script>

<a href="#main-content" class="skip-link" inert={is_page_inert}>Přejít na obsah</a>

{#if $is_authenticated}
  <div class="min-h-dvh bg-admin-canvas lg:grid lg:grid-cols-[17rem_minmax(0,1fr)]">
    <header
      inert={is_page_inert}
      class="sticky top-0 z-20 flex items-center justify-between border-t-4 border-b border-admin-surface-border border-t-admin-surface-accent bg-admin-surface px-4 py-3 lg:hidden"
    >
      <a href={resolve('/articles')} class="text-lg leading-7 font-semibold text-admin-canvas-fg">
        <Logo />
        <span class="sr-only">Administrace Persefony</span>
      </a>
      <button
        type="button"
        class="inline-flex size-11 items-center justify-center rounded-lg text-admin-canvas-fg hover:bg-admin-surface-hover"
        aria-label="Otevřít navigaci"
        aria-expanded={is_sidebar_open}
        aria-controls="admin-sidebar"
        bind:this={menu_button}
        onclick={open_sidebar}
      >
        <RiMenuLine class="size-5" aria-hidden="true" />
      </button>
    </header>

    {#if is_sidebar_open}
      <!-- For the pointer only: the keyboard closes the navigation with Escape or its close button. -->
      <button
        type="button"
        tabindex="-1"
        class="fixed inset-0 z-20 bg-admin-backdrop backdrop-blur-sm lg:hidden"
        aria-label="Zavřít navigaci"
        onclick={close_sidebar}
      ></button>
    {/if}

    <Sidebar
      is_open={is_sidebar_open}
      is_inert={is_sidebar_inert}
      {is_logging_out}
      onclose={close_sidebar}
      onlogout={logout}
      bind:close_button={sidebar_close_button}
    />

    <main id="main-content" tabindex="-1" inert={is_page_inert} class="min-w-0 focus:outline-none">
      {#if logout_error}
        <div class="mx-auto max-w-7xl px-4 pt-6 md:px-8">
          <Alert title="Chyba" text={logout_error} />
        </div>
      {/if}
      {@render children()}
    </main>
  </div>
{:else if is_login_page}
  <main id="main-content" tabindex="-1" class="focus:outline-none">
    {@render children()}
  </main>
{/if}

<ConfirmDialog confirmation={logout_confirmation} />
<Toaster />
