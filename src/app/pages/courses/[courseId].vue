<template>
   <div>
      <VDropdownMenu v-model:open="menuOpen">
         <UButton
            icon="lucide:user-round-plus"
            label="Invite other students"
            color="info"
            variant="solid"
         />

         <UButton icon="lucide:send" label="Send a message" variant="solid" />

         <UButton
            v-if="user.role === 'teacher'"
            icon="lucide:file-plus"
            label="Add content"
            variant="solid"
         />

         <UButton
            v-if="user.role === 'teacher'"
            icon="lucide:clipboard-plus"
            label="Add assignment"
            variant="solid"
         />

         <UButton
            v-if="detailsStore.course?.teacherId === user.id"
            icon="lucide:message-square-plus"
            label="Post discussion"
            variant="solid"
            @click="openPostDiscussion"
         />

         <UButton
            v-if="user.role === 'student' && route.path === composerLink.path && studentEnrollmentsStore.enrollments.some(row => row.courseId === route.params.courseId && row.status === 'approved')"
            icon="lucide:pen-line"
            label="Create post"
            variant="solid"
            :to="composerLink"
            @click="menuOpen = false"
         />

         <UButton
            v-if="user.role === 'student'"
            icon="lucide:log-out"
            label="Leave course"
            color="error"
            variant="solid"
         />

         <UButton
            v-if="user.role === 'teacher'"
            icon="lucide:trash-2"
            label="Delete course"
            color="error"
            variant="solid"
         />
      </VDropdownMenu>

      <!-- courses/:id/* here -->
      <NuxtPage />
   </div>
</template>

<script setup lang="ts">
import VPostDiscussionModal from "~/components/V/PostDiscussionModal.vue";

definePageMeta({ middleware: "authenticate-user" });

const route = useRoute();
const user = route.meta.user;
const contentsStore = useCourseContentsStore();
const assignmentsStore = useCourseAssignmentsStore();

const detailsStore = useCourseDetailsStore();
const studentEnrollmentsStore = useStudentEnrollmentsStore();
const menuOpen = ref(false);
const overlay = useOverlay();

function openPostDiscussion() {
   const course = detailsStore.course;
   if (!course || course.teacherId !== user.id) return;
   menuOpen.value = false;
   overlay.create(VPostDiscussionModal, { destroyOnClose: true })
      .open({ courseId: course.id, userId: user.id });
}

const composerLink = computed(() => ({
   path: `/courses/${route.params.courseId}/forum`,
   query: { compose: "post" },
}));

watch(
   () => route.params.courseId,
   (id) => {
      if (typeof id === "string") {
         detailsStore.load(id);
         contentsStore.load(id);
         assignmentsStore.load(id);
      }
   },
   { immediate: true },
);
</script>
