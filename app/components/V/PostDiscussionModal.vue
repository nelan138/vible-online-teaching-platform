<template>
  <UModal title="Post discussion" :dismissible="!status.saving" :close="!status.saving">
    <template #body>
      <form class="space-y-4" @submit.prevent="body.trim() && emit('submit', body.trim())">
        <UFormField label="Discussion" required>
          <UTextarea v-model="body" autofocus autoresize required :rows="4" class="w-full" />
        </UFormField>

        <p v-if="status.errorMessage" role="alert" class="text-sm text-error">{{ status.errorMessage }}</p>

        <div class="flex justify-end gap-2">
          <UButton label="Cancel" :disabled="status.saving" @click="emit('close')" />

          <UButton type="submit" label="Post" color="primary" variant="solid" :disabled="!body.trim()" :loading="status.saving" />
        </div>
      </form>
    </template>
  </UModal>
</template>

<script setup lang="ts">
import type { DialogStatus } from "~/composables/useDialogSubmit";

defineProps<{ status: DialogStatus }>();
const emit = defineEmits<{ submit: [body: string]; close: [] }>();
const body = ref("");
</script>
