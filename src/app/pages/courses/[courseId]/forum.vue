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
      <UPageAside />
    </template>

    <UPageHeader title="Forum" />

    <div class="w-full">
      <template v-if="canParticipate">
        <form
          v-if="composing"
          class="space-y-3 border-b border-default py-5"
          @submit.prevent="publish(null)"
        >
          <UFormField label="New post">
            <UTextarea
              v-model="postBody"
              autofocus
              autoresize
              :rows="3"
              required
              class="w-full"
            />
          </UFormField>
          <p
            v-if="error && error.parentId === null"
            role="alert"
            class="text-sm text-error"
          >
            {{ error.message }}
          </p>
          <div class="flex justify-end gap-2">
            <UButton
              label="Cancel"
              :disabled="saving"
              @click="closeComposer"
            />
            <UButton
              type="submit"
              label="Post"
              color="primary"
              variant="solid"
              :disabled="saving || !postBody.trim()"
            />
          </div>
        </form>

        <p v-if="!threads.length" class="py-8 text-muted">
          No discussions yet.
        </p>
        <div class="divide-y divide-default">
          <article v-for="thread in threads" :key="thread.id" class="py-4">
            <header
              class="flex flex-wrap items-baseline gap-x-2 text-xs text-muted"
            >
              <span class="font-semibold text-toned">{{
                thread.userName
              }}</span>
              <span aria-hidden="true">·</span>
              <time
                :datetime="thread.postedAt"
                :title="formatDate(thread.postedAt)"
                >{{ shortDate.format(new Date(thread.postedAt)) }}</time
              >
            </header>
            <p
              class="my-2 whitespace-pre-wrap wrap-anywhere text-lg font-medium leading-snug text-highlighted"
            >
              {{ thread.body }}
            </p>
            <UButton
              :label="`${thread.replies.length} ${thread.replies.length === 1 ? 'comment' : 'comments'}`"
              icon="i-lucide-message-circle"
              size="sm"
              variant="subtle"
              color="neutral"
              class="rounded-full"
              :aria-expanded="replyTo === thread.id"
              :disabled="saving"
              @click="openReply(replyTo === thread.id ? null : thread.id)"
            />

            <div
              v-if="replyTo === thread.id"
              class="mt-3 space-y-3 border-s border-default ps-3 sm:ps-5"
            >
              <div v-for="reply in thread.replies" :key="reply.id">
                <div class="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                  <span class="text-sm font-semibold text-highlighted">{{
                    reply.userName
                  }}</span>
                  <time :datetime="reply.postedAt" class="text-xs text-muted">{{
                    formatDate(reply.postedAt)
                  }}</time>
                </div>
                <p
                  class="mt-1 whitespace-pre-wrap wrap-anywhere text-sm leading-relaxed"
                >
                  {{ reply.body }}
                </p>
              </div>
              <form class="space-y-2" @submit.prevent="publish(thread.id)">
                <UFormField label="Add a comment">
                  <UTextarea
                    v-model="replyBody"
                    required
                    autoresize
                    class="w-full"
                    :rows="2"
                  />
                </UFormField>
                <p
                  v-if="error?.parentId === thread.id"
                  role="alert"
                  class="text-sm text-error"
                >
                  {{ error.message }}
                </p>
                <UButton
                  type="submit"
                  label="Comment"
                  color="primary"
                  variant="solid"
                  :disabled="saving || !replyBody.trim()"
                />
              </form>
            </div>
          </article>
        </div>
      </template>
      <p v-else class="py-6 text-muted">
        This forum is available to the course teacher and approved students.
      </p>
    </div>
  </UPage>
</template>

<script setup lang="ts">
const route = useRoute();
const user = route.meta.user;
const teacherCoursesStore = useTeacherCoursesStore();
const studentEnrollmentsStore = useStudentEnrollmentsStore();
const discussion = useCourseDiscussionStore();

if (user.role === "teacher") {
  await teacherCoursesStore.load(user.id);
} else {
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

const courseId = computed(() => String(route.params.courseId));
const canParticipate = computed(() =>
  courseLinks.value.some((link) => link.path === `/courses/${courseId.value}`),
);
const composing = computed(() => user.role === "student" && route.query.compose === "post");
function closeComposer() {
  const query = { ...route.query };
  delete query.compose;
  return navigateTo({ path: route.path, query }, { replace: true });
}
const postBody = ref("");
const replyBody = ref("");
const replyTo = ref<string | null>(null);
const saving = ref(false);
const error = ref<{ parentId: string | null; message: string } | null>(null);
const shortDate = new Intl.DateTimeFormat("en-GB", {
  dateStyle: "medium",
  timeZone: "UTC",
});
const dateFormat = new Intl.DateTimeFormat("en-GB", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "UTC",
});
function formatDate(date: string) {
  return dateFormat.format(new Date(date)) + " UTC";
}

watch(
  [courseId, canParticipate],
  ([id, allowed]) => {
    postBody.value = "";
    openReply(null);
    error.value = null;
    if (allowed) void discussion.load(id);
  },
  { immediate: true },
);

const threads = computed(() => {
  const children = new Map<string | null, DiscussionPost[]>();
  for (const post of discussion.posts) {
    const siblings = children.get(post.parentPostId);
    if (siblings) siblings.push(post);
    else children.set(post.parentPostId, [post]);
  }
  function repliesTo(id: string): DiscussionPost[] {
    return (children.get(id) ?? []).flatMap((reply) => [
      reply,
      ...repliesTo(reply.id),
    ]);
  }
  return [...(children.get(null) ?? [])]
    .reverse()
    .map((post) => ({ ...post, replies: repliesTo(post.id) }));
});

function openReply(parentId: string | null) {
  replyTo.value = parentId;
  replyBody.value = "";
  if (error.value?.parentId) error.value = null;
}

async function publish(parentId: string | null) {
  const draft = parentId === null ? postBody : replyBody;
  const body = draft.value.trim();
  if (!canParticipate.value || saving.value || !body) return;
  const id = courseId.value;
  saving.value = true;
  error.value = null;
  try {
    await discussion.add({
      courseId: id,
      userId: user.id,
      parentPostId: parentId,
      body,
    });
    if (courseId.value === id) {
      draft.value = "";
      if (parentId === null) await closeComposer();
    }
  } catch (cause) {
    if (courseId.value === id)
      error.value = {
        parentId,
        message:
          cause instanceof Error
            ? cause.message
            : "Could not publish the post.",
      };
  } finally {
    saving.value = false;
  }
}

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
</script>
