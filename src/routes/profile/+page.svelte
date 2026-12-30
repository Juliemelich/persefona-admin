<script lang="ts">
  import { patch_profile_email, patch_profile_password } from '$lib/api/auth'
  import Alert from '$lib/components/Alert.svelte'
  import Button from '$lib/components/Button.svelte'
  import Card from '$lib/components/Card.svelte'
  import CardTitle from '$lib/components/CardTitle.svelte'
  import Input from '$lib/components/Input.svelte'
  import LeaveGuard from '$lib/components/LeaveGuard.svelte'
  import PageHeader from '$lib/components/PageHeader.svelte'
  import Spinner from '$lib/components/Spinner.svelte'
  import { ApiError, ApiValidationError } from '$lib/errors'
  import { user } from '$lib/stores/auth'
  import { toast } from '$lib/toast.svelte'
  import { get } from 'svelte/store'

  // The API's limits: at least 12 Unicode code points, at most bcrypt's 72 bytes, never trimmed.
  const MIN_PASSWORD_CHARACTERS = 12
  const MAX_PASSWORD_BYTES = 72

  const THROTTLED_MESSAGE =
    'Příliš mnoho neúspěšných pokusů. Zkuste to prosím znovu za několik minut.'
  const WRONG_PASSWORD_MESSAGE = 'Současné heslo není správné.'

  // Passwords live only in these component fields: never in a store, the URL or browser storage,
  // and they are cleared once they have been used.
  let email_form = $state({ email: get(user)?.email ?? '', current_password: '' })
  let email_errors = $state({ email: '', current_password: '' })
  let email_element = $state<HTMLInputElement | null>(null)
  let email_password_element = $state<HTMLInputElement | null>(null)
  let is_saving_email = $state(false)
  let email_error = $state('')

  let password_form = $state({ current_password: '', new_password: '', confirmation: '' })
  let password_errors = $state({ current_password: '', new_password: '', confirmation: '' })
  let password_current_element = $state<HTMLInputElement | null>(null)
  let password_new_element = $state<HTMLInputElement | null>(null)
  let password_confirmation_element = $state<HTMLInputElement | null>(null)
  let is_saving_password = $state(false)
  let password_error = $state('')

  let has_unsaved = $derived(
    email_form.email.trim() !== ($user?.email ?? '') ||
      email_form.current_password !== '' ||
      Object.values(password_form).some((value) => value !== '')
  )

  function count_characters(value: string) {
    return [...value].length
  }

  function count_bytes(value: string) {
    return new TextEncoder().encode(value).length
  }

  function validate_current_password(value: string) {
    if (value === '') {
      return 'Zadejte současné heslo.'
    }
    if (count_bytes(value) > MAX_PASSWORD_BYTES) {
      return `Heslo může mít nejvýše ${MAX_PASSWORD_BYTES} bajtů.`
    }
    return ''
  }

  function get_connection_message(error: unknown) {
    return error instanceof TypeError
      ? 'Zkontrolujte připojení k internetu a zkuste to znovu.'
      : 'Zkuste to prosím znovu.'
  }

  function validate_email_form() {
    email_errors.email = ''
    email_errors.current_password = ''

    if (email_form.email.trim() === '') {
      email_errors.email = 'Zadejte e-mail.'
    } else if (email_element?.validity.typeMismatch) {
      email_errors.email = 'Zadejte e-mail ve tvaru jmeno@domena.cz.'
    }
    email_errors.current_password = validate_current_password(email_form.current_password)

    if (email_errors.email) {
      email_element?.focus()
      return false
    }
    if (email_errors.current_password) {
      email_password_element?.focus()
      return false
    }
    return true
  }

  async function handle_email_submit(event: SubmitEvent) {
    event.preventDefault()
    if (is_saving_email) {
      return
    }

    email_error = ''
    if (!validate_email_form()) {
      return
    }

    try {
      is_saving_email = true
      const { data } = await patch_profile_email({
        email: email_form.email.trim(),
        current_password: email_form.current_password,
      })

      // The API's answer is the source of truth, including its normalized email.
      user.set(data)
      email_form = { email: data.email, current_password: '' }
      toast.success('E-mail byl změněn.')
    } catch (error) {
      console.error(error)
      handle_email_error(error)
    } finally {
      is_saving_email = false
    }
  }

  function handle_email_error(error: unknown) {
    if (error instanceof ApiError && error.status === 403) {
      email_form.current_password = ''
      email_errors.current_password = WRONG_PASSWORD_MESSAGE
      email_password_element?.focus()
      return
    }

    if (error instanceof ApiError && error.status === 409) {
      email_errors.email = 'Tento e-mail už používá jiný účet, nebo byl účet mezitím změněn.'
      email_element?.focus()
      return
    }

    if (error instanceof ApiValidationError) {
      for (const { field } of error.errors) {
        if (field === 'email') {
          email_errors.email = 'Zadejte platný e-mail.'
        } else if (field === 'current_password') {
          email_errors.current_password = 'Zkontrolujte současné heslo.'
        }
      }
      return
    }

    email_error =
      error instanceof ApiError && error.status === 429
        ? THROTTLED_MESSAGE
        : get_connection_message(error)
  }

  function validate_password_form() {
    const { current_password, new_password, confirmation } = password_form

    password_errors.current_password = validate_current_password(current_password)
    password_errors.new_password = ''
    password_errors.confirmation = ''

    if (new_password === '') {
      password_errors.new_password = 'Zadejte nové heslo.'
    } else if (count_characters(new_password) < MIN_PASSWORD_CHARACTERS) {
      password_errors.new_password = `Nové heslo musí mít alespoň ${MIN_PASSWORD_CHARACTERS} znaků.`
    } else if (count_bytes(new_password) > MAX_PASSWORD_BYTES) {
      password_errors.new_password = `Nové heslo může mít nejvýše ${MAX_PASSWORD_BYTES} bajtů.`
    } else if (new_password === current_password) {
      password_errors.new_password = 'Nové heslo se musí lišit od současného.'
    } else if (confirmation !== new_password) {
      password_errors.confirmation = 'Hesla se neshodují.'
    }

    if (password_errors.current_password) {
      password_current_element?.focus()
      return false
    }
    if (password_errors.new_password) {
      password_new_element?.focus()
      return false
    }
    if (password_errors.confirmation) {
      password_confirmation_element?.focus()
      return false
    }
    return true
  }

  async function handle_password_submit(event: SubmitEvent) {
    event.preventDefault()
    if (is_saving_password) {
      return
    }

    password_error = ''
    if (!validate_password_form()) {
      return
    }

    try {
      is_saving_password = true
      const { data } = await patch_profile_password({
        current_password: password_form.current_password,
        new_password: password_form.new_password,
      })

      // The API has already set fresh session cookies for this browser, so the user stays
      // signed in; every other session has ended.
      user.set(data.staff)
      password_form = { current_password: '', new_password: '', confirmation: '' }
      toast.success('Heslo bylo změněno. Ostatní přihlášení byla ukončena.')
    } catch (error) {
      console.error(error)
      handle_password_error(error)
    } finally {
      is_saving_password = false
    }
  }

  function handle_password_error(error: unknown) {
    if (error instanceof ApiError && error.status === 403) {
      password_form.current_password = ''
      password_errors.current_password = WRONG_PASSWORD_MESSAGE
      password_current_element?.focus()
      return
    }

    if (error instanceof ApiValidationError) {
      for (const { field } of error.errors) {
        if (field === 'new_password') {
          password_errors.new_password = `Nové heslo musí mít alespoň ${MIN_PASSWORD_CHARACTERS} znaků, nejvýše ${MAX_PASSWORD_BYTES} bajtů a lišit se od současného.`
        } else if (field === 'current_password') {
          password_errors.current_password = 'Zkontrolujte současné heslo.'
        }
      }
      return
    }

    if (error instanceof ApiError && error.status === 429) {
      password_error = THROTTLED_MESSAGE
    } else if (error instanceof ApiError && error.status === 409) {
      password_error = 'Účet byl mezitím změněn. Obnovte stránku a zkuste to znovu.'
    } else {
      password_error = get_connection_message(error)
    }
  }
</script>

<svelte:head>
  <title>Profil | Persefona administrace</title>
</svelte:head>

<div class="mx-auto grid max-w-3xl gap-8 px-4 py-8 md:px-8">
  <PageHeader title="Profil" description="Přihlašovací e-mail a heslo účtu {$user?.full_name}." />

  <Card element="section">
    <form
      class="grid gap-5"
      aria-labelledby="email-heading"
      novalidate
      onsubmit={handle_email_submit}
    >
      <CardTitle id="email-heading">Změna e-mailu</CardTitle>

      {#if email_error}
        <Alert title="E-mail se nepodařilo změnit" text={email_error} />
      {/if}

      <Input
        id="profile-email"
        type="email"
        label="E-mail"
        required
        autocomplete="email"
        spellcheck={false}
        bind:value={email_form.email}
        bind:element={email_element}
        error={email_errors.email}
        oninput={() => (email_errors.email = '')}
      />
      <Input
        id="profile-email-current-password"
        type="password"
        label="Současné heslo"
        required
        autocomplete="current-password"
        bind:value={email_form.current_password}
        bind:element={email_password_element}
        error={email_errors.current_password}
        oninput={() => (email_errors.current_password = '')}
      />

      <div class="flex flex-wrap items-center gap-4">
        <Button type="submit" disabled={is_saving_email} aria-busy={is_saving_email}>
          {#if is_saving_email}
            <Spinner class="size-4" />
          {/if}
          Uložit e-mail
        </Button>
        <p class="leading-6 text-admin-canvas-muted" role="status">
          {is_saving_email ? 'Ukládání…' : ''}
        </p>
      </div>
    </form>
  </Card>

  <Card element="section">
    <form
      class="grid gap-5"
      aria-labelledby="password-heading"
      novalidate
      onsubmit={handle_password_submit}
    >
      <CardTitle id="password-heading">Změna hesla</CardTitle>
      <p class="leading-6 text-admin-canvas-muted">
        Po změně hesla zůstanete přihlášeni jen v tomto prohlížeči.
      </p>

      {#if password_error}
        <Alert title="Heslo se nepodařilo změnit" text={password_error} />
      {/if}

      <!-- Lets password managers store the new password for the right account. -->
      <input
        class="sr-only"
        type="email"
        autocomplete="username"
        value={$user?.email ?? ''}
        readonly
        tabindex="-1"
        aria-hidden="true"
      />

      <Input
        id="profile-current-password"
        type="password"
        label="Současné heslo"
        required
        autocomplete="current-password"
        bind:value={password_form.current_password}
        bind:element={password_current_element}
        error={password_errors.current_password}
        oninput={() => (password_errors.current_password = '')}
      />
      <Input
        id="profile-new-password"
        type="password"
        label="Nové heslo"
        required
        autocomplete="new-password"
        hint="Alespoň {MIN_PASSWORD_CHARACTERS} znaků, nejvýše {MAX_PASSWORD_BYTES} bajtů."
        bind:value={password_form.new_password}
        bind:element={password_new_element}
        error={password_errors.new_password}
        oninput={() => (password_errors.new_password = '')}
      />
      <Input
        id="profile-new-password-confirmation"
        type="password"
        label="Nové heslo znovu"
        required
        autocomplete="new-password"
        bind:value={password_form.confirmation}
        bind:element={password_confirmation_element}
        error={password_errors.confirmation}
        oninput={() => (password_errors.confirmation = '')}
      />

      <div class="flex flex-wrap items-center gap-4">
        <Button type="submit" disabled={is_saving_password} aria-busy={is_saving_password}>
          {#if is_saving_password}
            <Spinner class="size-4" />
          {/if}
          Změnit heslo
        </Button>
        <p class="leading-6 text-admin-canvas-muted" role="status">
          {is_saving_password ? 'Ukládání…' : ''}
        </p>
      </div>
    </form>
  </Card>
</div>

<LeaveGuard is_dirty={has_unsaved} />
