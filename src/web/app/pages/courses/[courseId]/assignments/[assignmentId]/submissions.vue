<template>
  <UContainer class="py-8">
    <UButton
      icon="lucide:arrow-left"
      variant="link"
      label="Back to assignment"
      :to="`/courses/${courseId}#assignment-${assignmentId}`"
    />

    <div v-if="loadError" class="space-y-3 py-6" role="alert">
      <p class="text-error">{{ loadError }}</p>
      <UButton label="Retry" @click="loadSubmissions" />
    </div>
    <p v-else-if="!assignment" role="status">Loading submissions…</p>
    <section v-else class="py-6" aria-labelledby="submissions-heading">
      <h2 id="submissions-heading" class="text-heading-2">
        {{ assignment.name }}
      </h2>

      <UTable :data="rows" :columns="columns" empty="No submissions yet">
        <template #file-cell="{ row }">
          <VFile
            :file="row.original.attachment"
            :downloading="downloading.has(row.original.attachment.id)"
            class="max-w-xs whitespace-normal"
            @download="download"
          />
        </template>

        <template #submittedAt-cell="{ row }">
          <time :datetime="row.original.submittedAt">{{
            formatDate(row.original.submittedAt)
          }}</time>
        </template>

        <template #score-cell="{ row }">{{
          row.original.score ?? "Ungraded"
        }}</template>

        <template #actions-cell="{ row }">
          <UButton
            :label="row.original.score === null ? 'Grade' : 'Edit grade'"
            @click="editGrade(row.original)"
          />
        </template>
      </UTable>
    </section>

    <UModal
      v-model:open="open"
      :title="`Grade ${selected?.studentName}`"
      :description="selected?.attachment.name"
      :dismissible="!saving"
      :close="!saving"
    >
      <template #body>
        <form class="space-y-4" @submit.prevent="saveGrade">
          <UFormField label="Score" required>
            <UInput
              v-model.number="score"
              type="number"
              min="0"
              max="9999.99"
              step="0.01"
              required
              autofocus
            />
          </UFormField>

          <UFormField label="Feedback (optional)">
            <UTextarea v-model="feedback" class="w-full" :rows="4" />
          </UFormField>

          <p v-if="errorMessage" role="alert" class="text-error">
            {{ errorMessage }}
          </p>

          <div class="flex justify-end gap-2">
            <UButton label="Cancel" :disabled="saving" @click="open = false" />

            <UButton
              type="submit"
              label="Save grade"
              color="primary"
              :loading="saving"
            />
          </div>
        </form>
      </template>
    </UModal>
  </UContainer>
</template>

<script setup lang="ts">
import type { TableColumn } from "@nuxt/ui";

definePageMeta({ teacherOnly: true, key: (route) => route.path });
const route = useRoute();
const courseId = String(route.params.courseId);
const assignmentId = String(route.params.assignmentId);
const store = useAssignmentSubmissionsStore();
const { download, downloading } = useFileDownload();
const assignment = ref<Assignment>();
const loadError = ref("");
async function loadSubmissions() {
  loadError.value = "";
  try {
    assignment.value = await store.load({ courseId, assignmentId });
  } catch (error) {
    loadError.value = error instanceof Error ? error.message : "Could not load submissions.";
  }
}
void loadSubmissions();
const rows = computed(() =>
  store.assignmentId === assignmentId
    ? [...store.submissions].sort(
        (a, b) => Date.parse(b.submittedAt) - Date.parse(a.submittedAt),
      )
    : [],
);
const columns: TableColumn<Submission>[] = [
  { accessorKey: "studentName", header: "Student" },
  { id: "file", header: "File" },
  { accessorKey: "submittedAt", header: "Submitted" },
  {
    id: "status",
    header: "Status",
    accessorFn: (row) =>
      row.isLate ? "Late" : "On time",
  },
  { accessorKey: "score", header: "Score" },
  { id: "actions", header: "Grading" },
];
const dateFormat = new Intl.DateTimeFormat("en-GB", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "UTC",
});
function formatDate(value: string) {
  return `${dateFormat.format(new Date(value))} UTC`;
}

const selected = ref<Submission>();
const score = ref<string | number>("");
const feedback = ref("");
const open = ref(false);
const saving = ref(false);
const errorMessage = ref("");

function editGrade(submission: Submission) {
  selected.value = submission;
  score.value = submission.score ?? "";
  feedback.value = submission.feedback ?? "";
  errorMessage.value = "";
  open.value = true;
}

async function saveGrade() {
  if (!selected.value || saving.value || score.value === "") return;
  errorMessage.value = "";
  saving.value = true;
  try {
    await store.grade(
      { courseId, assignmentId },
      selected.value.id,
      {
        score: Number(score.value),
        feedback: feedback.value.trim() || null,
      },
    );
    open.value = false;
  } catch (error) {
    errorMessage.value =
      error instanceof Error ? error.message : "Could not save the grade.";
  } finally {
    saving.value = false;
  }
}
</script>
