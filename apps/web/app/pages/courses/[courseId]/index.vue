<template>
  <UPage>
    <template #left>
      <UPageAside>
        <UContentNavigation
          :navigation="navLinks"
          :collapsible="false"
          variant="link"
          highlight
          class="px-8"
        />
      </UPageAside>
    </template>

    <template #right>
      <UPageAside>
        <UContentToc
          highlight
          highlight-color="primary"
          highlight-variant="circuit"
          :title="courseName"
          :links="tocLinks"
        />
      </UPageAside>
    </template>

    <h1 id="content" class="text-heading-1">Content</h1>

    <template v-for="content in contentsStore.contents" :key="content.id">
      <VContentCard
        :id="`content-${content.id}`"
        :title="content.name"
        :description="content.description"
        class="mb-8"
      >
        <template v-if="user.role === 'teacher'" #header-actions>
          <UButton icon="lucide:file-plus" label="Attach file(s)" />

          <VCardActions
            v-if="detailsStore.course?.teacherId === user.id"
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

        <VFile v-for="file in content.files" :key="file.id" :file="file" />
      </VContentCard>
    </template>

    <h1 id="assignments" class="text-heading-1">Assignments</h1>

    <template
      v-for="assignment in assignmentsStore.assignments"
      :key="assignment.id"
    >
      <VContentCard
        :id="`assignment-${assignment.id}`"
        :title="assignment.name"
        :description="assignment.description"
        class="mb-8"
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

          <template v-if="user.role === 'teacher'">
            <UButton
              v-if="detailsStore.course?.teacherId === user.id"
              icon="lucide:eye"
              label="See submissions"
              :to="`/courses/${assignment.courseId}/assignments/${assignment.id}/submissions`"
            />

            <UButton icon="lucide:file-plus" label="Attach file(s)" />

            <VCardActions
              v-if="detailsStore.course?.teacherId === user.id"
              kind="assignment"
              :item="assignment"
              :status="cardStatus"
              :open="activeCard === 'assignment:' + assignment.id"
              @update:open="setCardOpen('assignment:' + assignment.id, $event)"
              @update="changes => saveCard(() => assignmentsStore.update(assignment.id, changes))"
              @remove-attachments="ids => saveCard(() => assignmentsStore.removeAttachments(assignment.id, ids))"
              @delete="saveCard(() => assignmentsStore.delete(assignment.id))"
            />
          </template>
        </template>

        <template #footer>
          <div class="flex gap-2">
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
            <VFile :file="filesByAssignment.get(assignment.id)!" />

            <UButton
              icon="lucide:undo-2"
              label="Withdraw submission"
              color="neutral"
              variant="outline"
              :disabled="submitting"
              @click="withdraw(assignment.id)"
            />
          </div>
        </template>

        <VFile v-for="file in assignment.files" :key="file.id" :file="file" />
      </VContentCard>
    </template>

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
import { useDialogSubmit } from "~/composables/useDialogSubmit";
import type { ContentTocLink } from "@nuxt/ui";
const detailsStore = useCourseDetailsStore();
const courseName = computed(() => detailsStore.course?.name);
const contentsStore = useCourseContentsStore();
const route = useRoute();
const user = route.meta.user;
const teacherCoursesStore = useTeacherCoursesStore();
const studentEnrollmentsStore = useStudentEnrollmentsStore();
const assignmentsStore = useCourseAssignmentsStore();
const studentSubmissionStore = useStudentSubmissionStore();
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
const ACCEPTED_EXTENSIONS = ".pdf,.docx,.pptx,.xlsx,.zip,.png,.jpg,.jpeg";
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

async function withdraw(assignmentId: string) {
  const submission = submissionsByAssignment.value.get(assignmentId);
  if (!submission) return;
  submitting.value = true;
  try {
    await studentSubmissionStore.delete(submission.id);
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

const tocLinks = computed<ContentTocLink[]>(() => [
  {
    id: "content",
    depth: 2,
    text: "Content",
    children: contentsStore.contents.map((content) => ({
      id: `content-${content.id}`,
      depth: 3,
      text: content.name,
    })),
  },
  {
    id: "assignments",
    depth: 2,
    text: "Assignments",
    children: assignmentsStore.assignments.map((assignment) => ({
      id: `assignment-${assignment.id}`,
      depth: 3,
      text: assignment.name,
    })),
  },
]);

const navLinks = computed(() => {
  const path = `/courses/${route.params.courseId}`;
  return [
    {
      title: "Current course",
      path,
      children: [
        { title: "Content", path, exact: true },
        { title: "Participants", path: `${path}/roster` },
        { title: "Forum", path: `${path}/forum` },
      ],
    },
    { title: "Explore", path: "/user/courses", children: courseLinks.value },
    {
      title: "Go back",
      path: "/user/dashboard",
      children: [
        { title: "Dashboard", path: "/user/dashboard" },
        { title: "My courses", path: "/user/courses" },
      ],
    },
  ].filter((group) => group.children.length > 0);
});

/* *** */

if (user.role === "teacher") {
  await teacherCoursesStore.load(user.id);
} else {
  await studentSubmissionStore.loadForStudent(user.id);
  await studentEnrollmentsStore.load(user.id);
}

const courseLinks = computed(() => {
  if (user.role === "teacher") {
    return teacherCoursesStore.courses.map((course) => ({
      title: course.name,
      path: `/courses/${course.id}`,
    }));
  }

  return studentEnrollmentsStore.enrollments
    .filter((enrollment) => enrollment.status === "approved")
    .map((enrollment) => ({
      title: enrollment.courseName,
      path: `/courses/${enrollment.courseId}`,
    }));
});
</script>
