<template>
  <UContainer>
    <p v-if="loading" role="status" class="py-6">Loading course…</p>
    <div v-else-if="loadError || !course" role="alert" class="space-y-3 py-6">
      <p>{{ loadError || "This course is unavailable." }}</p>
      <UButton v-if="loadError" label="Retry" @click="loadCourse" />
      <UButton label="My courses" to="/user/courses" variant="link" />
    </div>

    <UPage v-else>
      <template #left>
        <nav aria-label="Course" class="min-w-0 py-4 lg:sticky lg:top-(--ui-header-height) lg:self-start">
          <h2 class="mb-2 font-semibold wrap-anywhere">{{ course.name }}</h2>
          <div class="flex flex-wrap gap-2 lg:flex-col">
            <NuxtLink :to="path" exact-active-class="text-primary" class="text-link">Content</NuxtLink>
            <NuxtLink :to="path + '/roster'" exact-active-class="text-primary" class="text-link">Participants</NuxtLink>
            <NuxtLink :to="path + '/forum'" exact-active-class="text-primary" class="text-link">Forum</NuxtLink>
          </div>
          <div class="mt-4 flex flex-col items-start gap-1">
            <p class="text-sm text-muted">Invite code</p>
            <code class="select-all">{{ course.inviteCode }}</code>
            <UButton
              icon="i-lucide-link"
              label="Copy invite link"
              size="sm"
              variant="soft"
              @click="copyInviteLink"
            />
            <p v-if="manualLink" class="max-w-full select-all text-sm wrap-anywhere">{{ manualLink }}</p>
          </div>
          <div v-if="courseLinks.length" class="mt-6 hidden space-y-2 lg:block">
            <h3 class="text-sm text-muted">Explore</h3>
            <NuxtLink
              v-for="link in courseLinks"
              :key="link.id"
              :to="'/courses/' + link.id"
              class="block wrap-anywhere text-link"
            >{{ link.name }}</NuxtLink>
          </div>
        </nav>
      </template>

      <VDropdownMenu v-if="owner || route.path === path + '/forum'" v-model:open="menuOpen">
        <UButton
          v-if="owner"
          icon="i-lucide-message-square-plus"
          label="Post discussion"
          @click="openPostDiscussion"
        />
        <UButton
          v-else
          icon="i-lucide-pen-line"
          label="Create post"
          :to="{ path: path + '/forum', query: { compose: 'post' } }"
          @click="menuOpen = false"
        />
        <UButton
          v-if="owner"
          icon="i-lucide-trash-2"
          label="Delete course"
          color="error"
          @click="openDeleteCourse"
        />
      </VDropdownMenu>
      <NuxtPage />
    </UPage>
  </UContainer>
</template>

<script setup lang="ts">
import VDeleteCoursesModal from "~/components/V/DeleteCoursesModal.vue";
import VPostDiscussionModal from "~/components/V/PostDiscussionModal.vue";

const route = useRoute();
const user = route.meta.user;
const courseId = String(route.params.courseId);
const path = `/courses/${courseId}`;
const details = useCourseDetailsStore();
const teacherCourses = useTeacherCoursesStore();
const enrollments = useStudentEnrollmentsStore();
const discussion = useCourseDiscussionStore();
const toast = useToast();
const menuOpen = ref(false);
const overlay = useOverlay();
const loading = ref(false);
const loadError = ref("");
const course = computed(() => details.course?.id === courseId ? details.course : null);
const owner = computed(() => course.value?.teacherId === user.id);
const manualLink = ref("");

async function copyInviteLink() {
  if (!course.value) return;
  const link = new URL("/user/courses", window.location.origin);
  link.searchParams.set("invite", course.value.inviteCode);
  try {
    await navigator.clipboard.writeText(link.href);
    manualLink.value = "";
    toast.add({ title: "Invite link copied" });
  } catch {
    manualLink.value = link.href;
    toast.add({ title: "Select and copy the link below the invite code", color: "warning" });
  }
}

const courseLinks = computed(() => user.role === "teacher"
  ? teacherCourses.courses
  : enrollments.enrollments
      .filter(row => row.status === "approved")
      .map(row => ({ id: row.courseId, name: row.courseName })));

async function loadCourse() {
  loading.value = true;
  loadError.value = "";
  try {
    await details.load(courseId);
  } catch (error) {
    loadError.value = error instanceof Error ? error.message : "Could not load the course.";
  } finally {
    loading.value = false;
  }
}

void loadCourse();
const links = user.role === "teacher" ? teacherCourses : enrollments;
void links.load(user.id).catch(() => toast.add({ title: "Could not refresh your course list", color: "error" }));

let closeDialog: (() => void) | undefined;
onScopeDispose(() => closeDialog?.());

function openPostDiscussion() {
  if (!owner.value || closeDialog) return;
  menuOpen.value = false;
  const modal = overlay.create(VPostDiscussionModal, { destroyOnClose: true });
  const { status, submit } = useDialogSubmit("Could not post the discussion.");
  closeDialog = modal.close;
  const dialog = modal.open({
    status,
    async onSubmit(body) {
      const saved = await submit(() => discussion.add({ courseId, parentPostId: null, body }));
      if (saved && closeDialog === modal.close) {
        modal.close();
        toast.add({ title: "Discussion posted" });
      }
    },
  });
  void dialog.result.then(() => { closeDialog = undefined; });
}

function openDeleteCourse() {
  if (!owner.value || !course.value || closeDialog) return;
  menuOpen.value = false;
  const modal = overlay.create(VDeleteCoursesModal, { destroyOnClose: true });
  const { status, submit } = useDialogSubmit("Could not delete the course.");
  closeDialog = modal.close;
  const dialog = modal.open({
    courses: [course.value],
    status,
    async onConfirm() {
      if (await submit(() => teacherCourses.delete(courseId)) && closeDialog === modal.close) {
        modal.close();
        await navigateTo("/user/courses", { replace: true });
      }
    },
  });
  void dialog.result.then(() => { closeDialog = undefined; });
}
</script>
