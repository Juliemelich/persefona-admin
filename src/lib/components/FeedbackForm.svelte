<script lang="ts">
  import { tick, untrack } from 'svelte'
  import { goto } from '$app/navigation'
  import { resolve } from '$app/paths'
  import {
    delete_feedback,
    post_feedback,
    publish_feedback,
    put_feedback,
    unpublish_feedback,
  } from '$lib/api/feedbacks'
  import { Confirmation } from '$lib/confirmation.svelte'
  import { ApiValidationError } from '$lib/errors'
  import { INCOMPLETE_OPTIONAL_DATE_MESSAGE } from '$lib/incomplete-input'
  import {
    CONSENT_FORMS,
    FEEDBACK_LIMITS,
    FEEDBACK_RECORD_LABELS,
    FIRST_CONSENT_DATE,
    MAX_ON_WEBSITE,
    get_feedback_confirmation,
    get_feedback_error_message,
    get_feedback_field_errors,
    get_feedback_note,
    get_today,
    is_feedback_form_dirty,
    to_feedback_form,
    to_feedback_request,
    validate_feedback_form,
    type FeedbackField,
    type FeedbackFormData,
    type FeedbackFormErrors,
  } from '$lib/feedbacks/feedback-form'
  import type { RecordAction } from '$lib/pages/record-actions'
  import { toast } from '$lib/toast.svelte'
  import type { AdminCourseFeedback } from '../../types/education'
  import Alert from './Alert.svelte'
  import Card from './Card.svelte'
  import CardTitle from './CardTitle.svelte'
  import ConfirmDialog from './ConfirmDialog.svelte'
  import Input from './Input.svelte'
  import LeaveGuard from './LeaveGuard.svelte'
  import RecordActions from './RecordActions.svelte'
  import Textarea from './Textarea.svelte'

  // One feedback of a course participant with the consent to publish it. The consent is given to
  // exact words, so changing them takes its confirmation back.
  let {
    feedback,
    onfeedback,
  }: {
    // Null for a new feedback.
    feedback: AdminCourseFeedback | null
    onfeedback: (feedback: AdminCourseFeedback) => void
  } = $props()

  const FIELD_IDS: [FeedbackField, string][] = [
    ['quote', 'feedback-quote'],
    ['signature', 'feedback-signature'],
    ['course', 'feedback-course'],
    ['consent_given_on', 'feedback-consent-date'],
    ['consent_form', `feedback-consent-form-${CONSENT_FORMS[0].value}`],
    ['consent_confirmed', 'feedback-consent-confirmed'],
  ]
  const was_new = untrack(() => feedback === null)
  const confirmation = new Confirmation()

  let form_data = $state<FeedbackFormData>(untrack(() => to_feedback_form(feedback)))
  let errors = $state<FeedbackFormErrors>({})
  let failure = $state<{ title: string; text: string } | null>(null)
  let pending = $state<RecordAction | null>(null)
  // The confirmation was taken back because the words changed.
  let is_consent_reset = $state(false)
  // Somebody has ticked the confirmation since the last save.
  let is_newly_confirmed = $state(false)
  let guard = $state<LeaveGuard | null>(null)

  let is_busy = $derived(pending !== null)
  let is_published = $derived(feedback?.status === 'published')
  // A half-typed date, which the form data hold as an empty one.
  let is_date_incomplete = $state(false)
  let is_dirty = $derived(
    is_feedback_form_dirty(form_data, to_feedback_form(feedback)) || is_date_incomplete
  )

  function clear(...fields: FeedbackField[]) {
    errors = Object.fromEntries(
      Object.entries(errors).filter(([name]) => !fields.includes(name as FeedbackField))
    )
  }

  function handle_text(field: 'quote' | 'signature' | 'course') {
    clear(field)
    if (form_data.consent_confirmed) {
      form_data.consent_confirmed = false
      is_newly_confirmed = false
      is_consent_reset = true
    }
  }

  async function focus_first_error() {
    await tick()
    const target = FIELD_IDS.find(([field]) => errors[field])
    if (target) {
      document.getElementById(target[1])?.focus()
    }
  }

  async function save(publish: boolean) {
    const was_published = is_published
    errors = validate_feedback_form(form_data, publish || was_published)
    if (is_date_incomplete) {
      errors.consent_given_on = INCOMPLETE_OPTIONAL_DATE_MESSAGE
    }
    if (Object.keys(errors).length > 0) {
      await focus_first_error()
      return false
    }

    pending = publish ? 'publish' : 'save'
    let saved = feedback
    let is_stored = false
    try {
      if (saved === null || is_dirty) {
        const request = to_feedback_request(form_data, is_newly_confirmed)
        saved = (await (saved === null ? post_feedback(request) : put_feedback(saved.id, request)))
          .data
        // The stored texts replace the typed ones, trimmed as the API keeps them.
        form_data = to_feedback_form(saved)
        is_consent_reset = false
        is_newly_confirmed = false
        onfeedback(saved)
        is_stored = true
      }
      if (publish) {
        saved = (await publish_feedback(saved.id)).data
        onfeedback(saved)
      }
    } catch (error) {
      console.error(error)
      if (error instanceof ApiValidationError) {
        errors = get_feedback_field_errors(error)
        // Somebody else changed the text meanwhile, so the loaded tick is about another wording.
        if (errors.consent_confirmed) {
          form_data.consent_confirmed = false
          is_newly_confirmed = false
        }
      }
      failure = {
        title: `Zpětnou vazbu se nepodařilo ${publish ? 'zveřejnit' : 'uložit'}`,
        text: `${get_feedback_error_message(error)}${is_stored ? ' Je uložená jako koncept a můžete pokračovat tady.' : ''}`,
      }
      pending = null
      await focus_first_error()
      return false
    }
    toast.success(
      saved.status === 'draft'
        ? 'Koncept je uložený. Na webu není vidět.'
        : !saved.is_on_website
          ? `Uloženo a zveřejněno. Na web se ale nevejde, ukazuje jen prvních ${MAX_ON_WEBSITE}.`
          : publish
            ? 'Zpětná vazba je na webu.'
            : 'Změny jsou uložené a na webu.'
    )
    pending = null
    // The saved feedback opens in place of the empty form, so going back does not offer it again.
    if (was_new) {
      await tick()
      await goto(resolve('/feedbacks/[id]', { id: saved.id }), { replaceState: true })
    }
    return true
  }

  async function handle_action(action: RecordAction) {
    if (is_busy) {
      return false
    }
    failure = null
    if (action === 'save' || action === 'publish') {
      return save(action === 'publish')
    }
    if (feedback === null) {
      return false
    }
    const { id } = feedback
    if (!(await confirmation.ask(get_feedback_confirmation(action, feedback))) || is_busy) {
      return false
    }

    pending = action
    try {
      if (action === 'unpublish') {
        // Unsaved edits stay in the form.
        onfeedback((await unpublish_feedback(id)).data)
        toast.success('Zpětná vazba byla stažena z webu.')
      } else {
        await delete_feedback(id)
        toast.success(`Zpětná vazba č. ${id} je smazaná z administrace i z webu.`)
        guard?.allow()
        await goto(resolve('/feedbacks'), { replaceState: true })
      }
    } catch (error) {
      console.error(error)
      failure = {
        title: `Zpětnou vazbu se nepodařilo ${action === 'delete' ? 'smazat' : 'stáhnout z webu'}`,
        text: get_feedback_error_message(error),
      }
      pending = null
      return false
    }
    pending = null
    return true
  }
</script>

<div class="grid grid-cols-1 gap-6">
  <div class="grid min-w-0 gap-6" inert={is_busy}>
    <Card element="section" class="grid gap-5" aria-labelledby="feedback-text-heading">
      <CardTitle id="feedback-text-heading">Co bude na webu</CardTitle>

      <div
        class="grid gap-2 rounded-lg border border-admin-warning-border bg-admin-warning-surface px-4 py-3 leading-6"
      >
        <p class="font-semibold">Autora nesmí jít poznat</p>
        <ul class="grid list-disc gap-1 pl-5">
          <li>Bez jména, pracoviště, města a data. Bez příběhu klienta.</li>
          <li>Podpis obecně: „sociální pracovnice“, ne „vedoucí terénního týmu“.</li>
          <li>
            Když měl kurz málo účastníků, kolegové ho mohou poznat i z profese a názvu kurzu. Podpis
            pak napište ještě obecněji, nebo citaci nezveřejňujte.
          </li>
        </ul>
      </div>

      <Textarea
        id="feedback-quote"
        label="Citace"
        required
        rows={5}
        hint="Přesně podle souhlasu, bez uvozovek. Uvozovky doplní web."
        max_length={FEEDBACK_LIMITS.quote}
        bind:value={form_data.quote}
        error={errors.quote}
        oninput={() => handle_text('quote')}
      />
      <Input
        id="feedback-signature"
        label="Podpis"
        autocomplete="off"
        hint="Profese nebo obecné označení, bez jména."
        max_length={FEEDBACK_LIMITS.signature}
        bind:value={form_data.signature}
        error={errors.signature}
        oninput={() => handle_text('signature')}
      />
      <Input
        id="feedback-course"
        label="Kurz"
        autocomplete="off"
        hint="Název kurzu, jak ho má web ukázat pod podpisem."
        max_length={FEEDBACK_LIMITS.course}
        bind:value={form_data.course}
        error={errors.course}
        oninput={() => handle_text('course')}
      />
    </Card>

    <Card element="section" class="grid gap-5" aria-labelledby="feedback-consent-heading">
      <CardTitle id="feedback-consent-heading">Souhlas autora</CardTitle>

      <p class="leading-6 text-admin-canvas-muted">
        Doklad o souhlasu zůstává u vás, sem se nenahrává. Na webu tyto údaje nejsou.
      </p>

      <Input
        id="feedback-consent-date"
        label="Datum souhlasu"
        type="date"
        class="max-w-md"
        min={FIRST_CONSENT_DATE}
        max={get_today()}
        bind:value={form_data.consent_given_on}
        bind:is_incomplete={is_date_incomplete}
        error={errors.consent_given_on}
        oninput={() => clear('consent_given_on')}
      />

      <fieldset
        class="grid min-w-0 gap-1"
        aria-describedby={errors.consent_form ? 'feedback-consent-form-error' : undefined}
      >
        <legend class="label">Jak byl souhlas daný</legend>
        {#each CONSENT_FORMS as { value, label } (value)}
          <label class="flex min-h-11 cursor-pointer items-start gap-3 py-2">
            <input
              id="feedback-consent-form-{value}"
              type="radio"
              name="feedback-consent-form"
              {value}
              bind:group={form_data.consent_form}
              class="mt-0.5 size-5 shrink-0 cursor-pointer border-admin-control-border text-admin-accent focus:ring-0 focus:ring-offset-0"
              onchange={() => clear('consent_form')}
            />
            <span class="min-w-0 leading-6 font-medium">{label}</span>
          </label>
        {/each}
        {#if errors.consent_form}
          <p id="feedback-consent-form-error" class="text-sm leading-5 text-admin-error">
            {errors.consent_form}
          </p>
        {/if}
      </fieldset>

      <div class="grid gap-1">
        <label class="flex min-h-11 cursor-pointer items-start gap-3 py-2">
          <input
            id="feedback-consent-confirmed"
            type="checkbox"
            bind:checked={form_data.consent_confirmed}
            aria-invalid={errors.consent_confirmed ? 'true' : undefined}
            aria-describedby={errors.consent_confirmed
              ? 'feedback-consent-confirmed-error'
              : undefined}
            class="mt-0.5 size-5 shrink-0 cursor-pointer rounded-sm border-admin-control-border text-admin-accent focus:ring-0 focus:ring-offset-0"
            onchange={() => {
              is_consent_reset = false
              is_newly_confirmed = form_data.consent_confirmed
              clear('consent_confirmed')
            }}
          />
          <span class="min-w-0 leading-6 font-medium">
            Máme písemný souhlas se zveřejněním přesně této citace, podpisu a kurzu.
          </span>
        </label>
        {#if errors.consent_confirmed}
          <p id="feedback-consent-confirmed-error" class="text-sm leading-5 text-admin-error">
            {errors.consent_confirmed}
          </p>
        {/if}
        <!-- Present from the start, so the change is announced. -->
        <div role="status">
          {#if is_consent_reset}
            <p
              class="mt-1 rounded-lg border border-admin-warning-border bg-admin-warning-surface px-4 py-3 leading-6"
            >
              Text se změnil, potvrzení souhlasu se proto zrušilo. Zaškrtněte ho znovu, jen když
              souhlas platí i pro nové znění.
            </p>
          {/if}
        </div>
      </div>
    </Card>
  </div>

  {#if failure}
    <Alert title={failure.title} text={failure.text} />
  {/if}

  <RecordActions
    id="feedback"
    status={feedback?.status ?? 'draft'}
    is_new={feedback === null}
    {is_dirty}
    labels={FEEDBACK_RECORD_LABELS}
    note={get_feedback_note(feedback)}
    {pending}
    onaction={handle_action}
  />
</div>

<LeaveGuard bind:this={guard} {is_dirty} />
<ConfirmDialog {confirmation} />
