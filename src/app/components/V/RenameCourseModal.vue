<template>
  <UModal
    title="Rename course"
    :dismissible="!saving"
    :close="!saving"
    :ui="{ content: 'max-w-md rounded-xl', footer: 'justify-end gap-2 bg-muted' }"
  >
    <template #body>
      <UForm :id="formId" :state="form" :validate="validate" class="space-y-4" @submit="save">
        <UFormField name="name" label="Course name" required>
          <UInput v-model="form.name" size="lg" autofocus class="w-full" />
        </UFormField>

        <p v-if="errorMessage" role="alert" class="text-sm text-error">{{ errorMessage }}</p>
      </UForm>
    </template>

    <template #footer>
      <UButton label="Cancel" color="neutral" variant="ghost" :disabled="saving" @click="emit('close')" />

      <UButton type="submit" :form="formId" label="Save" color="primary" variant="solid" :loading="saving" />
    </template>
  </UModal>
</template>

<script setup lang="ts">
const props = defineProps<{ courseId: string; name: string }>();
const emit = defineEmits<{ close: [] }>();
const store = useTeacherCoursesStore();
const formId = useId();
const form = reactive({ name: props.name });
const saving = ref(false);
const errorMessage = ref("");

function validate() {
  return form.name.trim() ? [] : [{ name: "name", message: "Enter a course name." }];
}

async function save() {
  if (saving.value) return;
  saving.value = true;
  errorMessage.value = "";
  try {
    await store.update(props.courseId, { name: form.name.trim() });
    emit("close");
  } catch (error) {
    errorMessage.value = error instanceof Error ? error.message : "Could not rename the course.";
  } finally {
    saving.value = false;
  }
}
</script>
