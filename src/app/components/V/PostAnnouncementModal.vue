<template>
  <UModal title="Post announcement" :dismissible="!saving" :close="!saving">
    <template #body>
      <form class="space-y-4" @submit.prevent="publish">
        <UFormField label="Announcement" required>
          <UTextarea v-model="body" autofocus autoresize required :rows="4" class="w-full" />
        </UFormField>

        <p v-if="errorMessage" role="alert" class="text-sm text-error">{{ errorMessage }}</p>

        <div class="flex justify-end gap-2">
          <UButton label="Cancel" :disabled="saving" @click="emit('close')" />

          <UButton type="submit" label="Post" color="primary" variant="solid" :disabled="!body.trim()" :loading="saving" />
        </div>
      </form>
    </template>
  </UModal>
</template>

<script setup lang="ts">
const props = defineProps<{ courseId: string; userId: string }>();
const emit = defineEmits<{ close: [] }>();
const discussion = useCourseDiscussionStore();
const body = ref("");
const saving = ref(false);
const errorMessage = ref("");

async function publish() {
  const message = body.value.trim();
  if (!message || saving.value) return;
  saving.value = true;
  errorMessage.value = "";
  try {
    await discussion.add({ courseId: props.courseId, userId: props.userId, parentPostId: null, body: message });
    emit("close");
  } catch (error) {
    errorMessage.value = error instanceof Error ? error.message : "Could not post the announcement.";
  } finally {
    saving.value = false;
  }
}
</script>
