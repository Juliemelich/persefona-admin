<script lang="ts">
  import { goto } from '$app/navigation'
  import { resolve } from '$app/paths'
  import { get_session, post_login } from '$lib/api/auth'
  import Alert from '$lib/components/Alert.svelte'
  import Button from '$lib/components/Button.svelte'
  import Card from '$lib/components/Card.svelte'
  import Input from '$lib/components/Input.svelte'
  import Spinner from '$lib/components/Spinner.svelte'
  import { ApiError, ApiValidationError } from '$lib/errors'
  import { user } from '$lib/stores/auth'

  let form_data = $state({
    email: '',
    password: '',
  })
  let field_errors = $state({
    email: '',
    password: '',
  })

  let email_element = $state<HTMLInputElement | null>(null)
  let password_element = $state<HTMLInputElement | null>(null)

  let is_logging_in = $state(false)
  let login_error = $state('')

  function validate() {
    field_errors.email = ''
    field_errors.password = ''

    if (form_data.email.trim() === '') {
      field_errors.email = 'Zadejte e-mail.'
    } else if (email_element?.validity.typeMismatch) {
      field_errors.email = 'Zadejte e-mail ve tvaru jmeno@domena.cz.'
    }

    if (form_data.password === '') {
      field_errors.password = 'Zadejte heslo.'
    }

    if (field_errors.email) {
      email_element?.focus()
      return false
    }

    if (field_errors.password) {
      password_element?.focus()
      return false
    }

    return true
  }

  // The API's field messages, worded in English; an unknown one gets the field's general text.
  const API_FIELD_MESSAGES: Record<string, string> = {
    'Email is required.': 'Zadejte e-mail.',
    'Password is required.': 'Zadejte heslo.',
    'Password must not exceed 72 bytes.': 'Heslo může mít nejvýše 72 bajtů.',
  }
  const FIELD_FALLBACK_MESSAGES = {
    email: 'Zkontrolujte e-mail.',
    password: 'Zkontrolujte heslo.',
  }

  // Shows each refused field's reason next to it, in Czech. Returns whether any field was marked.
  function show_field_errors(error: ApiValidationError) {
    for (const { field, message } of error.errors) {
      if (field === 'email' || field === 'password') {
        field_errors[field] = API_FIELD_MESSAGES[message] ?? FIELD_FALLBACK_MESSAGES[field]
      }
    }
    if (field_errors.email) {
      email_element?.focus()
    } else if (field_errors.password) {
      password_element?.focus()
    }
    return Boolean(field_errors.email || field_errors.password)
  }

  function get_login_error_message(error: unknown) {
    if (error instanceof ApiValidationError) {
      return 'Zkontrolujte zadané údaje a zkuste to znovu.'
    }

    if (error instanceof ApiError && error.status === 401) {
      return 'Neplatný e-mail nebo heslo.'
    }

    if (error instanceof ApiError && error.status === 429) {
      return 'Příliš mnoho neúspěšných pokusů o přihlášení. Zkuste to prosím znovu za několik minut.'
    }

    return 'Přihlášení se nezdařilo. Zkuste to prosím znovu.'
  }

  async function handle_submit(event: SubmitEvent) {
    event.preventDefault()

    if (is_logging_in) {
      return
    }

    login_error = ''
    if (!validate()) {
      return
    }

    try {
      is_logging_in = true

      await post_login({ email: form_data.email.trim(), password: form_data.password })
    } catch (error) {
      console.error(error)
      // Errors the fields can carry are shown next to them; anything else above the form.
      if (!(error instanceof ApiValidationError && show_field_errors(error))) {
        login_error = get_login_error_message(error)
      }
      is_logging_in = false
      return
    }

    // The API answered with session cookies; asking who they belong to confirms the browser
    // actually kept them before the shell is shown.
    try {
      const { data } = await get_session()
      user.set(data)

      await goto(resolve('/'))
    } catch (error) {
      console.error(error)
      login_error =
        'Přihlášení proběhlo, ale relaci se nepodařilo ověřit. Zkontrolujte, zda prohlížeč povoluje cookies, a zkuste to znovu.'
    } finally {
      is_logging_in = false
    }
  }
</script>

<svelte:head>
  <title>Přihlásit se | Persefona administrace</title>
</svelte:head>

<div class="flex min-h-dvh items-center justify-center p-4 md:p-8">
  <Card element="section" class="w-full max-w-md" aria-labelledby="login-title">
    <p class="text-sm leading-5 font-semibold tracking-wide text-admin-accent uppercase">
      Persefona
    </p>
    <h1 id="login-title" class="mt-2 text-2xl leading-8 font-semibold">
      Přihlášení do administrace
    </h1>
    <p class="mt-2 leading-6 text-admin-canvas-muted">Zadejte svůj e-mail a heslo.</p>

    <form class="mt-6" novalidate onsubmit={handle_submit}>
      {#if login_error}
        <Alert class="mb-6" title="Přihlášení se nezdařilo" text={login_error} />
      {/if}

      <div class="grid gap-5">
        <Input
          id="login-email"
          type="email"
          label="E-mail"
          required
          autocomplete="username"
          spellcheck={false}
          bind:value={form_data.email}
          bind:element={email_element}
          error={field_errors.email}
          oninput={() => (field_errors.email = '')}
        />
        <Input
          id="login-password"
          type="password"
          label="Heslo"
          required
          autocomplete="current-password"
          bind:value={form_data.password}
          bind:element={password_element}
          error={field_errors.password}
          oninput={() => (field_errors.password = '')}
        />
      </div>

      <Button type="submit" class="mt-8 w-full justify-center" aria-busy={is_logging_in}>
        {#if is_logging_in}
          <Spinner class="size-4" />
        {/if}
        Přihlásit se
      </Button>

      <p class="sr-only" role="status">
        {is_logging_in ? 'Přihlašuji…' : ''}
      </p>
    </form>
  </Card>
</div>
