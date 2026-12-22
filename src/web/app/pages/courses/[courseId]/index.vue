<template>
  <p v-if="loading" role="status" class="py-6">Loading course materials…</p>
  <div v-else-if="loadError" role="alert" class="space-y-3 py-6">
    <p class="text-error">{{ loadError }}</p>
    <UButton label="Retry" @click="loadMaterials" />
  </div>
  <UPage v-else>
    <template #right>
      <UPageAside>
        <nav aria-label="On this page" class="space-y-2 text-sm">
          <div v-for="section in tocLinks" :key="section.id">
            <a :href="'#' + section.id" class="font-semibold text-link">{{ section.text }}</a>
            <a v-for="item in section.children" :key="item.id" :href="'#' + item.id"
              class="block ps-3 py-1 text-link wrap-anywhere">{{ item.text }}</a>
          </div>
        </nav>
      </UPageAside>
    </template>

    <div class="flex flex-wrap items-baseline justify-between gap-2">
      <h1 id="content" class="text-heading-1 scroll-mt-20">Content</h1>
      <UButton v-if="owner" icon="i-lucide-plus" color="primary" label="Add content" @click="openItem('content')" />
    </div>

    <template v-for="content in contentsStore.contents" :key="content.id">
      <VContentCard
        :id="`content-${content.id}`"
        :title="content.name"
        :description="content.description"
        class="mb-8 scroll-mt-20"
      >
        <template v-if="owner" #header-actions>
          <UButton icon="i-lucide-file-plus" label="Attach file(s)" @click="openItem('content', content.id)" />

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

        <VFile v-for="file in content.files" :key="file.id" :file="file" :downloading="downloading.has(file.id)" @download="download" />
      </VContentCard>
    </template>

    <div class="flex flex-wrap items-baseline justify-between gap-2">
      <h1 id="assignments" class="text-heading-1 scroll-mt-20">Assignments</h1>
      <UButton v-if="owner" icon="i-lucide-plus" color="primary" label="Add assignment" @click="openItem('assignment')" />
    </div>

    <template
      v-for="assignment in assignmentsStore.assignments"
      :key="assignment.id"
    >
      <VContentCard
        :id="`assignment-${assignment.id}`"
        :title="assignment.name"
        :description="assignment.description"
        class="mb-8 scroll-mt-20"
      >
        <template #header-actions>
          <UButton
            v-if="user.role === 'student'"
            icon="lucide:file-plus"
            label="Submit file"
            :disabled="filesByAssignment.has(assignment.id) || submitting"
            :loading="submitting && pickedAssignment === assignment.id"
            @click="pickSubmission(assignment.id)"
          />

          <template v-if="owner">
            <UButton
              icon="lucide:eye"
              label="See submissions"
              :to="`/courses/${assignment.courseId}/assignments/${assignment.id}/submissions`"
            />

            <UButton icon="i-lucide-file-plus" label="Attach file(s)" @click="openItem('assignment', assignment.id)" />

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

            <UBadge
              v-if="user.role === 'student'"
              :color="filesByAssignment.has(assignment.id) ? 'info' : 'warning'"
              variant="outline"
              >{{
                filesByAssignment.has(assignment.id)
                  ? "submitted"
                  : "not submitted"
              }}
            </UBadge>
          </div>

          <div
            v-if="
              user.role === 'student' && filesByAssignment.has(assignment.id)
            "
          >
            <VFile
              :file="filesByAssignment.get(assignment.id)!"
              :downloading="downloading.has(filesByAssignment.get(assignment.id)!.id)"
              @download="download"
            />

            <p class="mb-2 text-sm">
              {{ submissionsByAssignment.get(assignment.id)?.isLate ? "Late" : "On time" }}
              · Score {{ submissionsByAssignment.get(assignment.id)?.score ?? "pending" }}
            </p>
            <p v-if="submissionsByAssignment.get(assignment.id)?.feedback" class="mb-3 whitespace-pre-wrap wrap-anywhere">
              {{ submissionsByAssignment.get(assignment.id)?.feedback }}
            </p>
            <UButton
              icon="lucide:undo-2"
              label="Withdraw submission"
              color="neutral"
              variant="outline"
              :disabled="submitting"
              @click="withdrawId = assignment.id"
            />
          </div>
        </template>

        <VFile v-for="file in assignment.files" :key="file.id" :file="file" :downloading="downloading.has(file.id)" @download="download" />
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
  </UPage>
</template>

<script setup lang="ts">
import { ALLOWED_UPLOAD_TYPES } from "#shared/upload";
import VCourseItemModal from "~/components/V/CourseItemModal.vue";
import { useDialogSubmit } from "~/composables/useDialogSubmit";
const detailsStore = useCourseDetailsStore();
const { download, downloading } = useFileDownload();
const contentsStore = useCourseContentsStore();
const route = useRoute();
const user = route.meta.user;
const assignmentsStore = useCourseAssignmentsStore();
const studentSubmissionStore = useStudentSubmissionStore();
const owner = computed(() => detailsStore.course?.teacherId === user.id);
const overlay = useOverlay();
let closeDialog: (() => void) | undefined;
onScopeDispose(() => closeDialog?.());

function openItem(kind: "content" | "assignment", id?: string) {
  if (!owner.value || closeDialog) return;
  const modal = overlay.create(VCourseItemModal, { destroyOnClose: true });
  closeDialog = modal.close;
  const { status, submit } = useDialogSubmit("Could not save the item.");
  const dialog = modal.open({
    kind,
    attachOnly: !!id,
    status,
    async onSubmit({ name, description, dueDate, allowLate, files }) {
      const saved = await submit(async () => {
        if (id) {
          const store = kind === "content" ? contentsStore : assignmentsStore;
          await store.update(id, { files });
        } else if (kind === "assignment") {
          await assignmentsStore.add({ courseId, name, description, dueDate, allowLate, files });
        } else {
          await contentsStore.add({ courseId, name, description, files });
        }
      });
      if (saved && closeDialog === modal.close) {
        modal.close();
        toast.add({ title: id ? "Files attached" : "Published", description: name || undefined });
      }
    },
  });
  void dialog.result.then(() => { closeDialog = undefined; });
}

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
const filesByAssignment = computed(
  () => new Map([...submissionsByAssignment.value].map(([id, row]) => [id, row.attachment])),
);

/* BR-06: the server re-checks the type and the 20 MiB limit (NFR-08). */
const ACCEPTED_EXTENSIONS = ALLOWED_UPLOAD_TYPES.map(type => type.extension).join(",");
const toast = useToast();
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
    toast.add({ title: "Submission received", description: file.name });
  } catch (error) {
    toast.add({
      title: "Could not submit the file",
      description: error instanceof Error ? error.message : undefined,
      color: "error",
    });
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
    toast.add({ title: "Submission withdrawn" });
  } catch (error) {
    toast.add({
      title: "Could not withdraw the submission",
      description: error instanceof Error ? error.message : undefined,
      color: "error",
    });
  } finally {
    submitting.value = false;
  }
}

/* *** */

const tocLinks = computed(() => [
  {
    id: "content",
    text: "Content",
    children: contentsStore.contents.map((content) => ({
      id: `content-${content.id}`,
      text: content.name,
    })),
  },
  {
    id: "assignments",
    text: "Assignments",
    children: assignmentsStore.assignments.map((assignment) => ({
      id: `assignment-${assignment.id}`,
      text: assignment.name,
    })),
  },
]);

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
  if (!loadError.value && (route.hash.startsWith("#assignment-") || route.hash.startsWith("#content-"))) {
    const id = route.hash.slice(1);
    await nextTick();
    document.getElementById(id)?.scrollIntoView();
  }
}
void loadMaterials();
</script>
