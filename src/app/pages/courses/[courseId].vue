<template>
   <div>
      <VDropdownMenu>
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
            v-if="user.role === 'teacher'"
            icon="lucide:megaphone"
            label="Post announcement"
            variant="solid"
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
definePageMeta({ middleware: "authenticate-user" });

const route = useRoute();
const user = route.meta.user;
const contentsStore = useCourseContentsStore();

/* *** */

/* *** */

watch(
   () => route.params.courseId,
   (id) => contentsStore.loadContents(id as string),
   { immediate: true },
);
</script>
