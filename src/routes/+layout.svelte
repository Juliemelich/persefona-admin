<script lang="ts">
  import '../app.css'
  import { goto, onNavigate } from '$app/navigation'
  import { resolve } from '$app/paths'
  import { page } from '$app/state'
  import { onMount } from 'svelte'
  import { post_logout } from '$lib/api/auth'
  import Alert from '$lib/components/Alert.svelte'
  import Button from '$lib/components/Button.svelte'
  import Logo from '$lib/components/Logo.svelte'
  import { ApiError } from '$lib/errors'
  import { is_authenticated, user } from '$lib/stores/auth'
  import { RiArticleLine, RiLogoutBoxRLine, RiMenuLine, RiUser3Line } from 'svelte-remixicon'

  let { children } = $props()

  const nav_items = [
    { href: '/articles', label: 'Články', icon: RiArticleLine },
    { href: '/profile', label: 'Profil', icon: RiUser3Line },
  ] as const
  type NavItem = (typeof nav_items)[number]

  let is_sidebar_open = $state(false)
  let is_logging_out = $state(false)
  let logout_error = $state('')

  function is_current_page(href: NavItem['href']) {
    const resolved_href = resolve(href)
    return page.url.pathname === resolved_href || page.url.pathname.startsWith(`${resolved_href}/`)
  }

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

    <aside
      id="admin-sidebar"
      class={[
        'fixed inset-y-0 left-0 z-30 flex h-dvh w-72 flex-col border-t-4 border-r border-admin-surface-border border-t-admin-surface-accent bg-admin-surface transition-transform duration-200 lg:sticky lg:top-0 lg:w-auto lg:translate-x-0',
        is_sidebar_open ? 'translate-x-0' : '-translate-x-full lg:translate-x-0',
      ]}
      aria-label="Administrace Persefony"
    >
      <a
        href={resolve('/articles')}
        class="mx-5 flex min-h-20 items-center rounded-md text-xl leading-7 font-semibold text-admin-canvas-fg hover:text-admin-accent"
      >
        <Logo />
        <span class="sr-only">Administrace Persefony</span>
      </a>

      <nav class="flex-1 px-4 py-3" aria-label="Hlavní navigace">
        <ul class="grid gap-1">
          {#each nav_items as item (item.href)}
            <li>
              <a
                href={resolve(item.href)}
                aria-current={is_current_page(item.href) ? 'page' : undefined}
                class={[
                  'flex min-h-11 items-center gap-3 rounded-lg px-3 py-2.5 font-semibold transition-colors',
                  is_current_page(item.href)
                    ? 'bg-admin-surface-hover text-admin-accent'
                    : 'text-admin-canvas-fg hover:bg-admin-surface-hover hover:text-admin-accent',
                ]}
              >
                <item.icon class="size-5 shrink-0" aria-hidden="true" />
                {item.label}
              </a>
            </li>
          {/each}
        </ul>
      </nav>

      <div class="grid gap-3 border-t border-admin-surface-border p-4">
        <div class="flex min-w-0 items-center gap-3">
          <span
            class="flex size-10 shrink-0 items-center justify-center rounded-full bg-admin-surface-hover text-admin-canvas-fg"
          >
            <RiUser3Line class="size-5" aria-hidden="true" />
          </span>
          <p class="grid min-w-0 text-sm leading-5">
            <span class="truncate font-semibold">{$user?.full_name}</span>
            <span class="truncate text-admin-canvas-muted">{$user?.email}</span>
          </p>
        </div>
        <Button
          variant="ghost"
          class="w-full justify-start"
          onclick={logout}
          aria-busy={is_logging_out}
        >
          <span aria-hidden="true"><RiLogoutBoxRLine class="size-5" /></span>
          Odhlásit se
        </Button>
      </div>
    </aside>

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
