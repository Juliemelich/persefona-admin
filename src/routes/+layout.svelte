<script lang="ts">
  import '../app.css'
  import { goto } from '$app/navigation'
  import { resolve } from '$app/paths'
  import { page } from '$app/state'
  import { post_logout } from '$lib/api/auth'
  import Alert from '$lib/components/Alert.svelte'
  import Button from '$lib/components/Button.svelte'
  import { ApiError } from '$lib/errors'
  import { is_authenticated, user } from '$lib/stores/auth'
  import { RiLogoutBoxRLine } from 'svelte-remixicon'

  let { children } = $props()

  let is_logging_out = $state(false)
  let logout_error = $state('')

  let is_articles_page = $derived(page.url.pathname.startsWith(resolve('/articles')))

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
  <header
    class="border-t-4 border-b border-t-admin-surface-accent border-b-admin-surface-border bg-admin-surface"
  >
    <div
      class="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-3 md:px-8"
    >
      <div class="flex flex-wrap items-center gap-6">
        <a
          href={resolve('/')}
          class="rounded-md text-lg leading-7 font-semibold text-admin-canvas-fg hover:text-admin-accent"
        >
          Persefona <span class="font-normal text-admin-canvas-muted">administrace</span>
        </a>

        <nav aria-label="Hlavní navigace">
          <a
            href={resolve('/articles')}
            aria-current={is_articles_page ? 'page' : undefined}
            class={[
              'rounded-md font-semibold hover:text-admin-accent',
              is_articles_page
                ? 'text-admin-accent underline underline-offset-4'
                : 'text-admin-canvas-fg',
            ]}
          >
            Články
          </a>
        </nav>
      </div>

      <div class="flex items-center gap-3">
        <p class="grid text-end text-sm leading-5">
          <span class="font-semibold">{$user?.full_name}</span>
          <span class="text-admin-canvas-muted">{$user?.email}</span>
        </p>
        <Button variant="ghost" onclick={logout} aria-busy={is_logging_out}>
          <span aria-hidden="true"><RiLogoutBoxRLine class="size-5" /></span>
          Odhlásit se
        </Button>
      </div>
    </div>
  </header>
{/if}

<main id="main-content" tabindex="-1" class="focus:outline-none">
  {#if $is_authenticated && logout_error}
    <div class="mx-auto max-w-7xl px-4 pt-6 md:px-8">
      <Alert title="Chyba" text={logout_error} />
    </div>
  {/if}

  {@render children()}
</main>
