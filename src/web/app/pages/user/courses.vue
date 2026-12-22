<template>
  <UContainer>
    <h1 class="text-heading-1">My Courses</h1>

    <div v-if="mode" class="mb-4 flex flex-wrap items-center gap-x-4 gap-y-2">
      <p id="course-picker-instructions" class="text-sm text-toned">
        {{
          mode === "single"
            ? "Choose a course to rename."
            : "Select courses to delete."
        }}
      </p>

      <div class="ms-auto flex items-center gap-2">
        <UButton
          label="Cancel"
          color="neutral"
          variant="ghost"
          @click="finishPicking"
        />

        <UButton
          v-if="mode === 'multiple'"
          :label="`Delete selected (${selectedIds.size})`"
          color="error"
          variant="solid"
          class="tabular-nums"
          :disabled="!selectedIds.size"
          @click="openDeleteCourses"
        />
      </div>
    </div>

    <p v-if="loading" role="status">Loading courses…</p>
    <div v-else-if="loadError" class="space-y-3" role="alert">
      <p class="text-error">{{ loadError }}</p>
      <UButton label="Retry" @click="loadCourses" />
    </div>
    <div v-else ref="grid" class="grid gap-4 sm:grid-cols-2 sm:gap-6 lg:grid-cols-3">
      <div v-for="card in cards" :key="card.key" class="relative min-w-0">
        <VCourseCard
          :inert="!!mode"
          class="h-full"
          :to="card.to"
          :title="card.title"
          :description="card.description"
          :author="card.author"
          :badge="card.badge"
          image="/img/default-card-cover.png"
        />

        <button
          v-if="mode"
          data-course-picker
          type="button"
          :aria-label="card.title"
          aria-describedby="course-picker-instructions"
          :aria-pressed="
            mode === 'multiple' ? selectedIds.has(card.key) : undefined
          "
          class="absolute inset-0 z-20 cursor-pointer rounded-lg focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-info motion-safe:transition-[box-shadow,background-color]"
          :class="
            mode === 'single'
              ? 'ring ring-accented hover:ring-2 hover:ring-info'
              : selectedIds.has(card.key)
                ? 'bg-error/5 ring-2 ring-error'
                : 'ring ring-accented hover:ring-2 hover:ring-error/60'
          "
          @click="pickCourse(card)"
        />
      </div>
    </div>

    <div v-if="!mode && !loading && !loadError" ref="actions">
      <VDropdownMenu v-model:open="menuOpen">
        <template v-if="user.role === 'teacher'">
          <UButton
            icon="lucide:trash"
            label="Delete course(s)"
            variant="solid"
            color="error"
            :disabled="!cards.length"
            @click="startPicking('multiple')"
          />

          <UButton
            icon="lucide:pen-line"
            label="Rename course"
            variant="solid"
            color="info"
            :disabled="!cards.length"
            @click="startPicking('single')"
          />

          <UButton
            icon="lucide:book-plus"
            label="Add course"
            variant="solid"
            color="info"
            @click="openAddCourse"
          />
        </template>

        <UButton
          v-if="user.role === 'student'"
          icon="lucide:log-in"
          label="Join course"
          variant="solid"
          @click="openJoinCourse()"
        />
      </VDropdownMenu>
    </div>
  </UContainer>
</template>

<script setup lang="ts">
import { useDialogSubmit } from "~/composables/useDialogSubmit";
import type { BadgeProps } from "@nuxt/ui"; // for CourseCard status badge
import VAddCourseModal from "~/components/V/AddCourseModal.vue";
import VJoinCourseModal from "~/components/V/JoinCourseModal.vue";
import VDeleteCoursesModal from "~/components/V/DeleteCoursesModal.vue";
import VRenameCourseModal from "~/components/V/RenameCourseModal.vue";
import { onKeyStroke } from "@vueuse/core";
import { useItemSelection } from "~/composables/useItemSelection";


const route = useRoute();
const teacherCoursesStore = useTeacherCoursesStore();
const studentEnrollmentsStore = useStudentEnrollmentsStore();

const user: User = route.meta.user;
const toast = useToast();
const overlay = useOverlay();
const menuOpen = ref(false);
const { mode, selectedIds, select, start, cancel } = useItemSelection();
const grid = useTemplateRef<HTMLElement>("grid");
const actions = useTemplateRef<HTMLElement>("actions");
let closeDialog: (() => void) | undefined;

async function startPicking(selectionMode: "single" | "multiple") {
  menuOpen.value = false;
  start(selectionMode);
  await nextTick();
  grid.value?.querySelector<HTMLButtonElement>("[data-course-picker]")?.focus();
}

async function finishPicking() {
  cancel();
  await nextTick();
  actions.value?.querySelector("button")?.focus();
}

onKeyStroke("Escape", () => {
  if (mode.value && !closeDialog) void finishPicking();
});

onScopeDispose(() => closeDialog?.());

async function showDialog(result: Promise<unknown>, close: () => void) {
  closeDialog = close;
  try {
    await result;
  } finally {
    closeDialog = undefined;
    await finishPicking();
  }
}

function pickCourse(card: Card) {
  if (closeDialog) return;
  select(card.key);
  if (mode.value === "single") {
    const modal = overlay.create(VRenameCourseModal, { destroyOnClose: true });
    const { status, submit } = useDialogSubmit("Could not rename the course.");
    const dialog = modal.open({
      name: card.title,
      status,
      async onSubmit(name) {
        const saved = await submit(() => teacherCoursesStore.update(card.key, { name }));
        if (saved && closeDialog === modal.close) modal.close();
      },
    });
    void showDialog(dialog.result, modal.close);
  }
}

function openDeleteCourses() {
  if (closeDialog || !selectedIds.value.size) return;
  const courses = teacherCoursesStore.courses.filter((course) =>
    selectedIds.value.has(course.id),
  );
  const modal = overlay.create(VDeleteCoursesModal, { destroyOnClose: true });
  const { status, submit } = useDialogSubmit("Could not delete the remaining courses.");
  const remaining = reactive([...courses]);
  const dialog = modal.open({
    courses: remaining,
    status,
    async onConfirm(courseIds) {
      const deleted = await submit(async () => {
        for (const id of courseIds) {
          await teacherCoursesStore.delete(id);
          remaining.shift();
        }
      });
      if (deleted && closeDialog === modal.close) modal.close();
    },
  });
  void showDialog(dialog.result, modal.close);
}

/* *** */

function openAddCourse() {
  menuOpen.value = false;
  const modal = overlay.create(VAddCourseModal, { destroyOnClose: true });
  const { status, submit } = useDialogSubmit("Could not create the course.");
  const dialog = modal.open({
    status,
    async onSubmit(course) {
      if (await submit(() => teacherCoursesStore.add(course))) {
        if (closeDialog === modal.close) modal.close();
      }
    },
  });
  void showDialog(dialog.result, modal.close);
}

function openJoinCourse(initialCode = "") {
  menuOpen.value = false;
  const modal = overlay.create(VJoinCourseModal, { destroyOnClose: true });
  const { status, submit } = useDialogSubmit("Could not send the request.");
  const dialog = modal.open({
    status,
    initialCode,
    async onSubmit(inviteCode) {
      const sent = await submit(() => studentEnrollmentsStore.add(user.id, inviteCode));
      if (sent && closeDialog === modal.close) {
        modal.close();
        toast.add({ title: "Join request sent", description: "Waiting for teacher approval." });
      }
    },
  });
  void showDialog(dialog.result, modal.close);
}

type Card = {
  key: string;
  to?: string;
  title: string;
  description?: string;
  author: { name: string };
  badge?: BadgeProps;
};

const statusColors = {
  pending: "warning",
  approved: "success",
  rejected: "error",
} satisfies Record<Enrollment["status"], BadgeProps["color"]>;

const loading = ref(false);
const loadError = ref("");
async function loadCourses() {
  loading.value = true;
  loadError.value = "";
  try {
    if (user.role === "teacher") await teacherCoursesStore.load(user.id);
    else await studentEnrollmentsStore.load(user.id);
  } catch (error) {
    loadError.value = error instanceof Error ? error.message : "Could not load courses.";
  } finally {
    loading.value = false;
  }
}
void loadCourses();

watch([loading, () => route.query.invite], ([busy, invite]) => {
  if (busy || loadError.value || invite === undefined || closeDialog) return;
  const query = { ...route.query };
  delete query.invite;
  void navigateTo({ path: route.path, query, hash: route.hash }, { replace: true });
  if (user.role !== "student") {
    toast.add({ title: "Only student accounts can join a course", color: "warning" });
    return;
  }
  const code = typeof invite === "string" ? invite.trim() : "";
  openJoinCourse(code.length <= 64 ? code : "");
});

const cards = computed<Card[]>(() => {
  if (user.role === "teacher") {
    return teacherCoursesStore.courses.map((course) => ({
      key: course.id,
      to: `/courses/${course.id}`,
      title: course.name,
      description: course.description,
      author: { name: course.teacherName },
    }));
  }

  return studentEnrollmentsStore.enrollments.map((enrollment) => ({
    key: enrollment.courseId,
    to: enrollment.status === "approved" ? `/courses/${enrollment.courseId}` : undefined,
    title: enrollment.courseName,
    description: enrollment.description,
    author: { name: enrollment.teacherName },
    badge: {
      label: enrollment.status,
      color: statusColors[enrollment.status],
      variant: "solid",
    },
  }));
});
</script>
