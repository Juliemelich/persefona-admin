<script lang="ts">
  import FeedbackForm from '$lib/components/FeedbackForm.svelte'
  import PageHeader from '$lib/components/PageHeader.svelte'
  import type { AdminCourseFeedback } from '../../../types/education'

  // Set once the first step is stored, so saving again after a failed publication continues with the
  // same feedback.
  let feedback = $state.raw<AdminCourseFeedback | null>(null)
</script>

<svelte:head>
  <title>Nová zpětná vazba | Persefona administrace</title>
</svelte:head>

<div class="mx-auto grid max-w-4xl grid-cols-1 gap-8 px-4 py-8 md:px-8">
  <PageHeader
    title="Nová zpětná vazba"
    description="Jen skutečná citace účastníka kurzu, který dal písemný souhlas s jejím zveřejněním."
    back={{ href: '/feedbacks', label: 'Zpět na zpětné vazby' }}
  />

  <FeedbackForm {feedback} onfeedback={(saved) => (feedback = saved)} />
</div>
