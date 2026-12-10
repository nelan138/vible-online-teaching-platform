<template>
  <UModal title="Add course" :dismissible="!saving" :close="!saving">
    <template #body>
      <UForm
        :state="form"
        :validate="validate"
        class="space-y-4"
        @submit="addCourse"
      >
        <UFormField name="name" label="Course name" required>
          <UInput v-model="form.name" autofocus class="w-full" />
        </UFormField>

        <UFormField name="description" label="Description">
          <UTextarea v-model="form.description" class="w-full" />
        </UFormField>

        <p v-if="errorMessage" role="alert" class="text-error">
          {{ errorMessage }}
        </p>

        <div class="flex justify-end gap-2">
          <UButton
            label="Cancel"
            color="neutral"
            variant="ghost"
            :disabled="saving"
            @click="emit('close')"
          />

          <UButton type="submit" label="Create" :loading="saving" color="primary" variant="solid"/>
        </div>
      </UForm>
    </template>
  </UModal>
</template>

<script setup lang="ts">
const props = defineProps<{ teacherId: string }>();
const emit = defineEmits<{ close: [] }>();
const store = useTeacherCoursesStore();
const form = reactive({ name: "", description: "" });
const saving = ref(false);
const errorMessage = ref("");

function validate() {
  return form.name.trim()
    ? []
    : [{ name: "name", message: "Enter a course name." }];
}

async function addCourse() {
  if (saving.value) return;
  saving.value = true;
  errorMessage.value = "";
  try {
    await store.add({
      teacherId: props.teacherId,
      name: form.name.trim(),
      description: form.description.trim(),
    });
    emit("close");
  } catch (error) {
    errorMessage.value =
      error instanceof Error ? error.message : "Could not create the course.";
  } finally {
    saving.value = false;
  }
}
</script>
