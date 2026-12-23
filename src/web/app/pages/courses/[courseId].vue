<template>
  <div class="px-4 sm:px-6 lg:px-0">
    <p v-if="loading" class="py-6 lg:px-4">Loading course…</p>
    <div v-else-if="loadError || !course" class="space-y-3 py-6 lg:px-4">
      <p>{{ loadError || "This course is unavailable." }}</p>
      <UButton v-if="loadError" label="Retry" @click="loadCourse" />
      <UButton label="My courses" to="/user/courses" variant="link" />
    </div>

    <UPage
      v-else
      :ui="{
        root: 'lg:grid-cols-[clamp(11rem,16vw,16rem)_minmax(0,1fr)_clamp(14rem,16vw,16rem)] lg:gap-6',
        left: 'lg:col-span-1',
        center: 'min-w-0 max-lg:order-last lg:col-span-1',
        right: 'lg:col-span-1 lg:self-start',
      }"
    >
      <template #left>
        <UPageAside class="block min-w-0 py-4 lg:ms-0 lg:self-start lg:py-8 lg:pe-2.5">
          <div class="hidden lg:block">
            <UInput
              ref="filterInput"
              v-model="filter"
              type="search"
              placeholder="Filter links"
              variant="soft"
              class="mb-8 w-full"
              @keydown.esc="filter = ''"
            >
              <template #trailing><UKbd value="/" /></template>
            </UInput>
            <UContentNavigation
              v-if="navigation.length"
              :navigation="navigation"
              :collapsible="false"
              variant="link"
              highlight
              :ui="{ linkTitle: 'whitespace-normal text-start wrap-anywhere' }"
            />
            <p v-else class="text-sm text-muted">No matching links.</p>
          </div>
          <div class="lg:hidden">
            <h2 class="font-semibold wrap-anywhere">{{ course.name }}</h2>
            <UNavigationMenu :items="sections" variant="link" class="-mx-2.5" />
          </div>
        </UPageAside>
      </template>

      <template #right>
        <UPageAside class="min-w-0 py-0 max-lg:contents lg:ms-0 lg:ps-0 lg:pe-4" :ui="{ container: 'max-lg:contents' }">
          <UContentToc
            v-if="isContent"
            v-model:open="tocOpen"
            :links="tocLinks"
            highlight
            highlight-variant="circuit"
            class="max-lg:order-1 lg:static lg:mx-0 lg:px-0"
            @move="tocOpen = false"
          >
            <template #link="{ link }">
              <span class="truncate" :title="link.text">{{ link.text }}</span>
            </template>
          </UContentToc>

          <template #bottom>
            <div
              class="flex flex-wrap items-center gap-3 pb-4 text-sm lg:flex-col lg:items-stretch"
              :class="isContent ? 'lg:border-t lg:border-default lg:pt-5' : 'lg:pt-8'"
            >
              <div class="flex grow items-baseline gap-2 lg:justify-between">
                <span class="font-semibold text-highlighted">Invite code</span>
                <code class="select-all tracking-wide text-muted">{{ course.inviteCode }}</code>
              </div>
              <UButton
                icon="i-lucide-link"
                label="Copy invite link"
                size="sm"
                variant="soft"
                class="justify-center"
                @click="copyInviteLink"
              />
              <p v-if="manualLink" class="min-w-0 select-all wrap-anywhere">{{ manualLink }}</p>
            </div>
          </template>
        </UPageAside>
      </template>

      <VDropdownMenu v-if="owner || route.path === path + '/forum'" v-model:open="menuOpen">
        <template v-if="owner && isContent">
          <UButton icon="i-lucide-file-plus" label="Add content" @click="openItem('content')" />
          <UButton icon="i-lucide-clipboard-plus" label="Add assignment" @click="openItem('assignment')" />
        </template>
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
      <NuxtPage @attach-files="openItem" />
    </UPage>
  </div>
</template>

<script setup lang="ts">
import VCourseItemModal from "~/components/V/CourseItemModal.vue";
import VDeleteCoursesModal from "~/components/V/DeleteCoursesModal.vue";
import VPostDiscussionModal from "~/components/V/PostDiscussionModal.vue";

const route = useRoute();
const user = route.meta.user;
const courseId = String(route.params.courseId);
const path = `/courses/${courseId}`;
const details = useCourseDetailsStore();
const contentsStore = useCourseContentsStore();
const assignmentsStore = useCourseAssignmentsStore();
const teacherCourses = useTeacherCoursesStore();
const enrollments = useStudentEnrollmentsStore();
const discussion = useCourseDiscussionStore();
const toast = useAppToast();
const menuOpen = ref(false);
const overlay = useOverlay();
const loading = ref(false);
const loadError = ref("");
const course = computed(() => details.course?.id === courseId ? details.course : null);
const owner = computed(() => course.value?.teacherId === user.id);
const manualLink = ref("");
const filter = ref("");
const filterInput = useTemplateRef("filterInput");
defineShortcuts({ "/": () => filterInput.value?.inputRef?.focus() });

const isContent = computed(() => route.path === path || route.path === path + "/");
const tocOpen = ref(false);
const tocLinks = computed(() => [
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

async function copyInviteLink() {
  if (!course.value) return;
  const link = new URL("/user/courses", window.location.origin);
  link.searchParams.set("invite", course.value.inviteCode);
  try {
    await navigator.clipboard.writeText(link.href);
    manualLink.value = "";
    toast.success("Invite link copied");
  } catch {
    manualLink.value = link.href;
    toast.warning("Select and copy the link below the invite code");
  }
}

const courseLinks = computed(() => user.role === "teacher"
  ? teacherCourses.courses
  : enrollments.enrollments
      .filter(row => row.status === "approved")
      .map(row => ({ id: row.courseId, name: row.courseName })));

const sections = [
  { label: "Content", to: path, exact: true },
  { label: "Participants", to: path + "/roster" },
  { label: "Forum", to: path + "/forum" },
];

type CourseNavigationItem = {
  title: string;
  path: string;
  exact?: boolean;
  children?: CourseNavigationItem[];
};

const navigation = computed<CourseNavigationItem[]>(() => {
  if (!course.value) return [];
  const query = filter.value.trim().toLowerCase();
  return [
    {
      title: course.value.name,
      path,
      children: sections.map(item => ({ title: item.label, path: item.to, exact: item.exact })),
    },
    {
      title: "Explore",
      path: "/user/courses",
      children: [
        { title: "My courses", path: "/user/courses" },
        ...courseLinks.value
          .filter(link => link.id !== courseId)
          .map(link => ({ title: link.name, path: "/courses/" + link.id })),
      ],
    },
  ].map(group => ({
    ...group,
    children: group.children.filter(link => link.title.toLowerCase().includes(query)),
  })).filter(group => group.children.length);
});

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
void links.load(user.id).catch(() => toast.error("Could not refresh your course list"));

let closeDialog: (() => void) | undefined;
onScopeDispose(() => closeDialog?.());

function openItem(kind: "content" | "assignment", id?: string) {
  if (!owner.value || closeDialog) return;
  menuOpen.value = false;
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
        toast.success(id ? "Files attached" : "Published", name || undefined);
      }
    },
  });
  void dialog.result.then(() => { closeDialog = undefined; });
}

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
        toast.success("Discussion posted");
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
