<template>
  <UDropdownMenu :items="items" :content="{ align: 'end' }">
    <UButton icon="lucide:ellipsis-vertical" :aria-label="`Actions for ${item.name}`" />
  </UDropdownMenu>

  <UModal
    v-model:open="open"
    :title="`${action} · ${item.name}`"
    :description="deleteMessage"
    :dismissible="!saving"
    :close="!saving"
  >
    <template #body>
      <form class="space-y-4" @submit.prevent="save">
        <UFormField v-if="action === 'Rename'" label="Name" required>
          <UInput v-model="draft" autofocus required class="w-full" />
        </UFormField>

        <UFormField v-else-if="action === 'Edit description'" label="Description">
          <UTextarea v-model="draft" autofocus class="w-full" />
        </UFormField>

        <UCheckboxGroup
          v-else-if="action === 'Remove attachment(s)'"
          v-model="selectedFiles"
          legend="Attachments to remove"
          :items="fileOptions"
        />

        <p v-if="errorMessage" role="alert" class="text-sm text-error">{{ errorMessage }}</p>

        <div class="flex justify-end gap-2">
          <UButton label="Cancel" color="neutral" variant="ghost" :disabled="saving" @click="open = false" />

          <UButton
            type="submit"
            :label="submitLabel"
            :color="destructive ? 'error' : 'primary'"
            :disabled="!canSave"
            :loading="saving"
          />
        </div>
      </form>
    </template>
  </UModal>
</template>

<script setup lang="ts">
const props = defineProps<{ kind: "content" | "assignment"; item: Content | Assignment }>();
const contents = useCourseContentsStore();
const assignments = useCourseAssignmentsStore();
const actions = ["Rename", "Edit description", "Remove attachment(s)", "Delete"] as const;
type Action = typeof actions[number];

const action = ref<Action>("Rename");
const open = ref(false);
const draft = ref("");
const selectedFiles = ref<string[]>([]);
const saving = ref(false);
const errorMessage = ref("");

const items = computed(() => actions.map(label => ({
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
  if (action.value === "Rename") return Boolean(draft.value.trim());
  if (action.value === "Remove attachment(s)") return selectedFiles.value.length > 0;
  return true;
});

function start(next: Action) {
  action.value = next;
  draft.value = next === "Rename" ? props.item.name : props.item.description;
  selectedFiles.value = [];
  errorMessage.value = "";
  open.value = true;
}

async function save() {
  if (saving.value || !canSave.value) return;
  saving.value = true;
  errorMessage.value = "";
  const store = props.kind === "assignment" ? assignments : contents;
  const id = props.item.id;
  try {
    switch (action.value) {
      case "Rename":
        await store.update(id, { name: draft.value.trim() });
        break;
      case "Edit description":
        await store.update(id, { description: draft.value.trim() });
        break;
      case "Remove attachment(s)":
        await store.removeAttachments(id, selectedFiles.value);
        break;
      case "Delete":
        await store.delete(id);
        break;
    }
    open.value = false;
  } catch (error) {
    errorMessage.value = error instanceof Error ? error.message : "Could not save the change.";
  } finally {
    saving.value = false;
  }
}
</script>
