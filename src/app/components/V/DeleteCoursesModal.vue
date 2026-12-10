<template>
  <UModal
    :title="courses.length === 1 ? 'Delete course?' : 'Delete courses?'"
    description="Course content, assignments, submissions, discussions, and enrollments will also be deleted."
    :dismissible="!deleting"
    :close="!deleting"
    :ui="{ content: 'max-w-md rounded-xl', description: 'pe-4', footer: 'justify-end gap-2 bg-muted' }"
  >
    <template #body>
      <ul class="divide-y divide-default rounded-lg border border-default">
        <li v-for="course in remaining" :key="course.id" class="flex items-start gap-3 px-3 py-2.5">
          <UIcon name="i-lucide-book-open" aria-hidden="true" class="mt-0.5 size-4 shrink-0 text-muted" />

          <span class="min-w-0 text-sm font-medium wrap-anywhere text-highlighted">{{ course.name }}</span>
        </li>
      </ul>

      <p v-if="errorMessage" role="alert" class="mt-4 text-sm text-error">{{ errorMessage }}</p>
    </template>

    <template #footer>
      <UButton label="Cancel" color="neutral" variant="ghost" autofocus :disabled="deleting" @click="emit('close')" />

      <UButton :label="`Delete (${remaining.length})`" color="error" variant="solid" :loading="deleting" @click="confirmDelete" />
    </template>
  </UModal>
</template>

<script setup lang="ts">
const props = defineProps<{ courses: Pick<Course, "id" | "name">[] }>();
const emit = defineEmits<{ close: [] }>();
const store = useTeacherCoursesStore();
const remaining = ref([...props.courses]);
const deleting = ref(false);
const errorMessage = ref("");

async function confirmDelete() {
  if (deleting.value) return;
  deleting.value = true;
  errorMessage.value = "";
  try {
    for (const course of [...remaining.value]) {
      await store.delete(course.id);
      remaining.value.shift();
    }
    emit("close");
  } catch (error) {
    errorMessage.value = error instanceof Error ? error.message : "Could not delete the remaining courses.";
  } finally {
    deleting.value = false;
  }
}
</script>
