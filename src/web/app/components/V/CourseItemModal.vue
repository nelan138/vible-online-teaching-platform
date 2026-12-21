<template>
  <UModal :title="title" :dismissible="!status.saving" :close="!status.saving">
    <template #body>
      <form class="space-y-4" @submit.prevent="save">
        <template v-if="!attachOnly">
          <UFormField label="Name" required>
            <UInput v-model="name" autofocus required :maxlength="200" class="w-full" />
          </UFormField>
          <UFormField label="Description">
            <UTextarea v-model="description" :maxlength="10000" class="w-full" />
          </UFormField>
          <template v-if="kind === 'assignment'">
            <UFormField label="Deadline (local time)" required>
              <UInput v-model="dueDate" type="datetime-local" required class="w-full" />
            </UFormField>
            <UCheckbox v-model="allowLate" label="Allow late submissions" />
          </template>
        </template>
        <label class="block text-sm">
          Files (up to 20, 20 MiB each)
          <input
            type="file"
            class="mt-2 block w-full file:cursor-pointer file:rounded file:bg-elevated file:px-3 file:py-2"
            :accept="accept"
            :required="attachOnly"
            multiple
            @change="pickFiles"
          >
        </label>
        <p v-if="fileError || status.errorMessage" role="alert" class="text-error">
          {{ fileError || status.errorMessage }}
        </p>
        <div class="flex justify-end gap-2">
          <UButton label="Cancel" :disabled="status.saving" @click="emit('close')" />
          <UButton
            type="submit"
            :label="attachOnly ? 'Attach files' : 'Publish'"
            variant="solid"
            color="primary"
            :loading="status.saving"
            :disabled="!!fileError || (attachOnly ? !files.length : !name.trim())"
          />
        </div>
      </form>
    </template>
  </UModal>
</template>

<script setup lang="ts">
import { ALLOWED_UPLOAD_TYPES, MAX_UPLOAD_BYTES } from "#shared/upload";
import type { DialogStatus } from "~/composables/useDialogSubmit";

const props = defineProps<{ kind: "content" | "assignment"; attachOnly: boolean; status: DialogStatus }>();
const emit = defineEmits<{
  submit: [data: { name: string; description: string; dueDate: string; allowLate: boolean; files: File[] }];
  close: [];
}>();
const title = computed(() => props.attachOnly ? "Attach files" : props.kind === "assignment" ? "Add assignment" : "Add content");
const name = ref("");
const description = ref("");
const dueDate = ref("");
const allowLate = ref(false);
const files = shallowRef<File[]>([]);
const accept = ALLOWED_UPLOAD_TYPES.map(type => type.extension).join(",");
const fileError = computed(() => {
  if (files.value.length > 20) return "Choose up to 20 files.";
  if (files.value.some(file => !file.size || file.size > MAX_UPLOAD_BYTES)) return "Choose nonempty files up to 20 MiB each.";
  return "";
});

function pickFiles(event: Event) {
  files.value = Array.from((event.target as HTMLInputElement).files ?? []);
}

function save() {
  if (props.status.saving || fileError.value) return;
  emit("submit", {
    name: name.value.trim(),
    description: description.value.trim(),
    dueDate: dueDate.value,
    allowLate: allowLate.value,
    files: files.value,
  });
}
</script>
