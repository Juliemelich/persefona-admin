<script lang="ts">
  import '../app.css'
  import { goto, onNavigate } from '$app/navigation'
  import { resolve } from '$app/paths'
  import { onMount } from 'svelte'
  import { post_logout } from '$lib/api/auth'
  import Alert from '$lib/components/Alert.svelte'
  import Logo from '$lib/components/Logo.svelte'
  import Sidebar from '$lib/components/Sidebar.svelte'
  import { ApiError } from '$lib/errors'
  import { is_authenticated, user } from '$lib/stores/auth'
  import { RiMenuLine } from 'svelte-remixicon'

  let { children } = $props()

  let is_sidebar_open = $state(false)
  let is_logging_out = $state(false)
  let logout_error = $state('')

  function handle_keydown(event: KeyboardEvent) {
    if (event.key === 'Escape') {
      is_sidebar_open = false
    }
  }

  onMount(() => {
    window.addEventListener('keydown', handle_keydown)
    return () => window.removeEventListener('keydown', handle_keydown)
  })

  onNavigate(() => {
    is_sidebar_open = false
  })

  async function logout() {
    if (is_logging_out) {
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

<a href="#main-content" class="skip-link">Přejít na obsah</a>

{#if $is_authenticated}
  <div class="min-h-dvh bg-admin-canvas lg:grid lg:grid-cols-[17rem_minmax(0,1fr)]">
    <header
      class="sticky top-0 z-20 flex items-center justify-between border-t-4 border-b border-admin-surface-border border-t-admin-surface-accent bg-admin-surface px-4 py-3 lg:hidden"
    >
      <a href={resolve('/articles')} class="text-lg leading-7 font-semibold text-admin-canvas-fg">
        <Logo />
        <span class="sr-only">Administrace Persefony</span>
      </a>
      <button
        type="button"
        class="inline-flex size-11 items-center justify-center rounded-lg text-admin-canvas-fg hover:bg-admin-surface-hover"
        aria-label={is_sidebar_open ? 'Zavřít navigaci' : 'Otevřít navigaci'}
        aria-expanded={is_sidebar_open}
        aria-controls="admin-sidebar"
        onclick={() => (is_sidebar_open = !is_sidebar_open)}
      >
        <RiMenuLine class="size-5" />
      </button>
    </header>

    {#if is_sidebar_open}
      <button
        type="button"
        class="fixed inset-0 z-20 bg-admin-canvas-fg/40 backdrop-blur-sm lg:hidden"
        aria-label="Zavřít navigaci"
        onclick={() => (is_sidebar_open = false)}
      ></button>
    {/if}

    <Sidebar is_open={is_sidebar_open} {is_logging_out} onlogout={logout} />

    <main id="main-content" tabindex="-1" class="min-w-0 focus:outline-none">
      {#if logout_error}
        <div class="mx-auto max-w-7xl px-4 pt-6 md:px-8">
          <Alert title="Chyba" text={logout_error} />
        </div>
      {/if}
      {@render children()}
    </main>
  </div>
{:else}
  <main id="main-content" tabindex="-1" class="focus:outline-none">
    {@render children()}
  </main>
{/if}
