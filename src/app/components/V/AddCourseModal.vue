<template>
  <UModal title="Add course" :dismissible="!status.saving" :close="!status.saving">
    <template #body>
      <UForm
        :state="form"
        :validate="validate"
        class="space-y-4"
        @submit="emit('submit', { name: form.name.trim(), description: form.description.trim() })"
      >
        <UFormField name="name" label="Course name" required>
          <UInput v-model="form.name" autofocus class="w-full" />
        </UFormField>

        <UFormField name="description" label="Description">
          <UTextarea v-model="form.description" class="w-full" />
        </UFormField>

        <p v-if="status.errorMessage" role="alert" class="text-error">
          {{ status.errorMessage }}
        </p>

        <div class="flex justify-end gap-2">
          <UButton
            label="Cancel"
            color="neutral"
            variant="ghost"
            :disabled="status.saving"
            @click="emit('close')"
          />

          <UButton type="submit" label="Create" :loading="status.saving" color="primary" variant="solid"/>
        </div>
      </UForm>
    </template>
  </UModal>
</template>

<script setup lang="ts">
import type { DialogStatus } from "~/composables/useDialogSubmit";

defineProps<{ status: DialogStatus }>();
const emit = defineEmits<{
  submit: [course: { name: string; description: string }];
  close: [];
}>();
const form = reactive({ name: "", description: "" });

function validate() {
  return form.name.trim()
    ? []
    : [{ name: "name", message: "Enter a course name." }];
}
</script>
