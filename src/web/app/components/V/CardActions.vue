<template>
  <UDropdownMenu :items="items" :content="{ align: 'end' }">
    <UButton icon="lucide:ellipsis-vertical" :aria-label="`Actions for ${item.name}`" />
  </UDropdownMenu>

  <UModal
    v-model:open="open"
    :title="`${action} · ${item.name}`"
    :description="deleteMessage"
    :dismissible="!status.saving"
    :close="!status.saving"
  >
    <template #body>
      <form class="space-y-4" @submit.prevent="save">
        <UFormField v-if="action === 'Rename'" label="Name" required>
          <UInput v-model="draft" autofocus required class="w-full" />
        </UFormField>

        <UFormField v-else-if="action === 'Edit description'" label="Description">
          <UTextarea v-model="draft" autofocus class="w-full" />
        </UFormField>

        <UCheckbox
          v-else-if="action === 'Late submissions'"
          v-model="allowLate"
          label="Allow late submissions"
        />

        <UCheckboxGroup
          v-else-if="action === 'Remove attachment(s)'"
          v-model="selectedFiles"
          legend="Attachments to remove"
          :items="fileOptions"
        />

        <p v-if="status.errorMessage" role="alert" class="text-sm text-error">{{ status.errorMessage }}</p>

        <div class="flex justify-end gap-2">
          <UButton label="Cancel" color="neutral" variant="ghost" :disabled="status.saving" @click="open = false" />

          <UButton
            type="submit"
            :label="submitLabel"
            :color="destructive ? 'error' : 'primary'"
            :disabled="!canSave"
            :loading="status.saving"
          />
        </div>
      </form>
    </template>
  </UModal>
</template>

<script setup lang="ts">
import type { DialogStatus } from "~/composables/useDialogSubmit";

const props = defineProps<{ kind: "content" | "assignment"; item: Content | Assignment; status: DialogStatus }>();
const emit = defineEmits<{
  update: [changes: { name: string } | { description: string }];
  updateLate: [allowLate: boolean];
  removeAttachments: [fileIds: string[]];
  delete: [];
}>();
const actions = ["Rename", "Edit description", "Late submissions", "Remove attachment(s)", "Delete"] as const;
type Action = typeof actions[number];

const action = ref<Action>("Rename");
const open = defineModel<boolean>("open", { required: true });
const draft = ref("");
const allowLate = ref(false);
const selectedFiles = ref<string[]>([]);

const items = computed(() => actions
  .filter(label => label !== "Late submissions" || props.kind === "assignment")
  .map(label => ({
    label,
    disabled: label === "Remove attachment(s)" && !props.item.files.length,
    onSelect: () => start(label),
  })));
const fileOptions = computed(() => props.item.files.map(file => ({ label: file.name, value: file.id })));
const destructive = computed(() => action.value === "Delete" || action.value === "Remove attachment(s)");
const submitLabel = computed(() => action.value === "Delete" ? "Delete" : destructive.value ? "Remove" : "Save");
const deleteMessage = computed(() => {
  if (action.value !== "Delete") return undefined;
  return props.kind === "assignment"
    ? "This will delete the assignment and its submissions."
    : "This will delete the course content and its attachments.";
});
const canSave = computed(() => {
  if (action.value === "Late submissions") return "allowLate" in props.item && allowLate.value !== props.item.allowLate;
  if (action.value === "Rename") return Boolean(draft.value.trim());
  if (action.value === "Remove attachment(s)") return selectedFiles.value.length > 0;
  return true;
});

function start(next: Action) {
  action.value = next;
  if (next === "Late submissions" && "allowLate" in props.item) allowLate.value = props.item.allowLate;
  draft.value = next === "Rename" ? props.item.name : props.item.description;
  selectedFiles.value = [];
  open.value = true;
}

function save() {
  if (props.status.saving || !canSave.value) return;
  switch (action.value) {
    case "Late submissions":
      emit("updateLate", allowLate.value);
      break;
    case "Rename":
      emit("update", { name: draft.value.trim() });
      break;
    case "Edit description":
      emit("update", { description: draft.value.trim() });
      break;
    case "Remove attachment(s)":
      emit("removeAttachments", [...selectedFiles.value]);
      break;
    case "Delete":
      emit("delete");
      break;
  }
}
</script>
