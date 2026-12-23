<template>
  <p v-if="loading" class="py-6">Loading course materials…</p>
  <div v-else-if="loadError" class="space-y-3 py-6">
    <p class="text-error">{{ loadError }}</p>
    <UButton label="Retry" @click="loadMaterials" />
  </div>
  <div v-else @vue:mounted="scrollToAnchor">
    <h1 id="content" class="text-heading-1 scroll-mt-32 lg:scroll-mt-20">Content</h1>

    <template v-for="content in contentsStore.contents" :key="content.id">
      <VContentCard
        :id="`content-${content.id}`"
        :title="content.name"
        :description="content.description"
        class="mb-8 scroll-mt-32 lg:scroll-mt-20"
      >
        <template v-if="owner" #header-actions>
          <UButton icon="i-lucide-file-plus" label="Attach file(s)" @click="emit('attachFiles', 'content', content.id)" />

          <VCardActions
            kind="content"
            :item="content"
            :status="cardStatus"
            :open="activeCard === 'content:' + content.id"
            @update:open="setCardOpen('content:' + content.id, $event)"
            @update="changes => saveCard(() => contentsStore.update(content.id, changes))"
            @remove-attachments="ids => saveCard(() => contentsStore.removeAttachments(content.id, ids))"
            @delete="saveCard(() => contentsStore.delete(content.id))"
          />
        </template>

        <template v-if="content.files.length" #default>
          <VFile v-for="file in content.files" :key="file.id" :file="file" :downloading="downloading.has(file.id)" @download="download" />
        </template>
      </VContentCard>
    </template>

    <h1 id="assignments" class="text-heading-1 scroll-mt-32 lg:scroll-mt-20">Assignments</h1>

    <template
      v-for="{ assignment, submission } in assignmentCards"
      :key="assignment.id"
    >
      <VContentCard
        :id="`assignment-${assignment.id}`"
        :title="assignment.name"
        :description="assignment.description"
        class="mb-8 scroll-mt-32 lg:scroll-mt-20"
      >
        <template #header-actions>
          <template v-if="user.role === 'student'">
            <UButton
              v-if="submission"
              icon="lucide:undo-2"
              label="Withdraw submission"
              color="neutral"
              variant="outline"
              :disabled="submitting"
              @click="withdrawId = assignment.id"
            />
            <UButton
              v-else
              icon="lucide:file-plus"
              label="Submit file"
              :disabled="submitting"
              :loading="submitting && pickedAssignment === assignment.id"
              @click="pickSubmission(assignment.id)"
            />
          </template>

          <template v-if="owner">
            <UButton
              icon="lucide:eye"
              label="See submissions"
              :to="`/courses/${assignment.courseId}/assignments/${assignment.id}/submissions`"
            />

            <UButton icon="i-lucide-file-plus" label="Attach file(s)" @click="emit('attachFiles', 'assignment', assignment.id)" />

            <VCardActions
              kind="assignment"
              :item="assignment"
              :status="cardStatus"
              :open="activeCard === 'assignment:' + assignment.id"
              @update:open="setCardOpen('assignment:' + assignment.id, $event)"
              @update="changes => saveCard(() => assignmentsStore.update(assignment.id, changes))"
              @update-late="allowLate => saveCard(() => assignmentsStore.update(assignment.id, { allowLate }))"
              @remove-attachments="ids => saveCard(() => assignmentsStore.removeAttachments(assignment.id, ids))"
              @delete="saveCard(() => assignmentsStore.delete(assignment.id))"
            />
          </template>
        </template>

        <template #footer>
          <div class="flex flex-wrap gap-2">
            <UBadge color="neutral" variant="subtle">
              <time :datetime="assignment.dueDate"
                >Due
                {{ deadline.format(new Date(assignment.dueDate)) }} UTC</time
              >
            </UBadge>

            <UBadge color="neutral" variant="subtle">
              {{
                assignment.allowLate
                  ? "Late submissions allowed"
                  : "No late submissions"
              }}
            </UBadge>

            <div v-if="submission" class="flex flex-wrap gap-2">
              <UBadge :color="submission.isLate ? 'warning' : 'info'" variant="outline">
                {{ submission.isLate ? "submitted late" : "submitted" }}
              </UBadge>
              <UBadge color="neutral" variant="subtle">
                {{ submission.score ?? "not graded" }}
              </UBadge>
            </div>
            <UBadge v-else-if="user.role === 'student'" color="warning" variant="outline">
              not submitted
            </UBadge>
          </div>

          <div v-if="submission">
            <VFile
              :file="submission.attachment"
              :downloading="downloading.has(submission.attachment.id)"
              @download="download"
            />

            <p v-if="submission.feedback" class="mt-2 whitespace-pre-wrap wrap-anywhere">
              {{ submission.feedback }}
            </p>
          </div>
        </template>

        <template v-if="assignment.files.length" #default>
          <VFile v-for="file in assignment.files" :key="file.id" :file="file" :downloading="downloading.has(file.id)" @download="download" />
        </template>
      </VContentCard>
    </template>

    <UModal
      :open="withdrawId !== null"
      title="Withdraw submission?"
      description="This removes your file, score, and feedback. You can submit again only while the assignment accepts submissions."
      :dismissible="!submitting"
      :close="!submitting"
      @update:open="open => { if (!open) withdrawId = null }"
    >
      <template #footer>
        <UButton label="Cancel" :disabled="submitting" @click="withdrawId = null" />
        <UButton label="Withdraw" variant="solid" color="error" :loading="submitting" @click="withdraw" />
      </template>
    </UModal>

    <input
      ref="fileInput"
      type="file"
      class="hidden"
      tabindex="-1"
      :accept="ACCEPTED_EXTENSIONS"
      @change="onFilePicked"
    >
  </div>
</template>

<script setup lang="ts">
import { ALLOWED_UPLOAD_TYPES } from "#shared/upload";
import { useDialogSubmit } from "~/composables/useDialogSubmit";

const emit = defineEmits<{ attachFiles: [kind: "content" | "assignment", id: string] }>();
const detailsStore = useCourseDetailsStore();
const { download, downloading } = useFileDownload();
const contentsStore = useCourseContentsStore();
const route = useRoute();
const user = route.meta.user;
const assignmentsStore = useCourseAssignmentsStore();
const studentSubmissionStore = useStudentSubmissionStore();
const owner = computed(() => detailsStore.course?.teacherId === user.id);

const activeCard = ref<string | null>(null);
const { status: cardStatus, submit: submitCard } = useDialogSubmit("Could not save the change.");

function setCardOpen(key: string, open: boolean) {
  if (cardStatus.saving) return;
  if (open || activeCard.value === key) {
    activeCard.value = open ? key : null;
    cardStatus.errorMessage = "";
  }
}

async function saveCard(save: () => Promise<unknown>) {
  if (await submitCard(save)) activeCard.value = null;
}

const deadline = new Intl.DateTimeFormat("en-GB", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "UTC",
});
const submissionsByAssignment = computed(
  () => new Map(studentSubmissionStore.studentSubmissions.map((row) => [row.assignmentId, row])),
);
const assignmentCards = computed(() =>
  assignmentsStore.assignments.map(assignment => ({
    assignment,
    submission: user.role === "student" ? submissionsByAssignment.value.get(assignment.id) : undefined,
  })),
);

/* BR-06: the server re-checks the type and the 20 MiB limit (NFR-08). */
const ACCEPTED_EXTENSIONS = ALLOWED_UPLOAD_TYPES.map(type => type.extension).join(",");
const toast = useAppToast();
const fileInput = useTemplateRef<HTMLInputElement>("fileInput");
const pickedAssignment = ref<string | null>(null);
const submitting = ref(false);

function pickSubmission(assignmentId: string) {
  pickedAssignment.value = assignmentId;
  fileInput.value?.click();
}

async function onFilePicked(event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  const assignmentId = pickedAssignment.value;
  input.value = "";
  if (!file || !assignmentId) return;
  submitting.value = true;
  try {
    await studentSubmissionStore.add({ assignmentId, attachment: file });
    toast.success("Submission received", file.name);
  } catch (error) {
    toast.error("Could not submit the file", error);
  } finally {
    submitting.value = false;
  }
}

const withdrawId = ref<string | null>(null);
async function withdraw() {
  const assignmentId = withdrawId.value;
  if (!assignmentId || submitting.value) return;
  const submission = submissionsByAssignment.value.get(assignmentId);
  if (!submission) return;
  submitting.value = true;
  try {
    await studentSubmissionStore.delete(submission.id);
    withdrawId.value = null;
    toast.success("Submission withdrawn");
  } catch (error) {
    toast.error("Could not withdraw the submission", error);
  } finally {
    submitting.value = false;
  }
}

/* *** */

const loading = ref(false);
const loadError = ref("");
const courseId = String(route.params.courseId);
async function loadMaterials() {
  loading.value = true;
  loadError.value = "";
  try {
    await Promise.all([
      contentsStore.load(courseId),
      assignmentsStore.load(courseId),
      user.role === "student" && studentSubmissionStore.loadForStudent(user.id),
    ]);
  } catch (error) {
    loadError.value = error instanceof Error ? error.message : "Could not load course materials.";
  } finally {
    loading.value = false;
  }
}

function scrollToAnchor() {
  if (route.hash) document.getElementById(route.hash.slice(1))?.scrollIntoView();
}

// UContentToc starts observing the anchors when Nuxt finishes loading the page.
await loadMaterials();
</script>
