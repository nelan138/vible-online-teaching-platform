<template>
  <UModal
    title="Rename course"
    :dismissible="!status.saving"
    :close="!status.saving"
    :ui="{ content: 'max-w-md rounded-xl', footer: 'justify-end gap-2 bg-muted' }"
  >
    <template #body>
      <UForm :id="formId" :state="form" :validate="validate" class="space-y-4" @submit="emit('submit', form.name.trim())">
        <UFormField name="name" label="Course name" required>
          <UInput v-model="form.name" size="lg" autofocus class="w-full" />
        </UFormField>

        <p v-if="status.errorMessage" role="alert" class="text-sm text-error">{{ status.errorMessage }}</p>
      </UForm>
    </template>

    <template #footer>
      <UButton label="Cancel" color="neutral" variant="ghost" :disabled="status.saving" @click="emit('close')" />

      <UButton type="submit" :form="formId" label="Save" color="primary" variant="solid" :loading="status.saving" />
    </template>
  </UModal>
</template>

<script setup lang="ts">
import type { DialogStatus } from "~/composables/useDialogSubmit";

const props = defineProps<{ name: string; status: DialogStatus }>();
const emit = defineEmits<{ submit: [name: string]; close: [] }>();
const formId = useId();
const form = reactive({ name: props.name });

function validate() {
  return form.name.trim() ? [] : [{ name: "name", message: "Enter a course name." }];
}
</script>
