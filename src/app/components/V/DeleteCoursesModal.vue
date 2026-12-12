<template>
  <UModal
    :title="courses.length === 1 ? 'Delete course?' : 'Delete courses?'"
    description="Course content, assignments, submissions, discussions, and enrollments will also be deleted."
    :dismissible="!status.saving"
    :close="!status.saving"
    :ui="{ content: 'max-w-md rounded-xl', description: 'pe-4', footer: 'justify-end gap-2 bg-muted' }"
  >
    <template #body>
      <ul class="divide-y divide-default rounded-lg border border-default">
        <li v-for="course in courses" :key="course.id" class="flex items-start gap-3 px-3 py-2.5">
          <UIcon name="i-lucide-book-open" aria-hidden="true" class="mt-0.5 size-4 shrink-0 text-muted" />

          <span class="min-w-0 text-sm font-medium wrap-anywhere text-highlighted">{{ course.name }}</span>
        </li>
      </ul>

      <p v-if="status.errorMessage" role="alert" class="mt-4 text-sm text-error">{{ status.errorMessage }}</p>
    </template>

    <template #footer>
      <UButton label="Cancel" color="neutral" variant="ghost" autofocus :disabled="status.saving" @click="emit('close')" />

      <UButton :label="`Delete (${courses.length})`" color="error" variant="solid" :loading="status.saving" @click="emit('confirm', courses.map(course => course.id))" />
    </template>
  </UModal>
</template>

<script setup lang="ts">
import type { DialogStatus } from "~/composables/useDialogSubmit";

defineProps<{ courses: Pick<Course, "id" | "name">[]; status: DialogStatus }>();
const emit = defineEmits<{ confirm: [courseIds: string[]]; close: [] }>();
</script>
