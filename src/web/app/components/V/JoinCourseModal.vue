<template>
  <UModal title="Join course" :dismissible="!status.saving" :close="!status.saving">
    <template #body>
      <UForm
        :state="form"
        :validate="validate"
        class="space-y-4"
        @submit="emit('submit', form.inviteCode.trim())"
      >
        <UFormField name="inviteCode" label="Invite code" required>
          <UInput v-model="form.inviteCode" autofocus autocomplete="off" class="w-full" />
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

          <UButton type="submit" label="Request to join" :loading="status.saving" color="primary" variant="solid" />
        </div>
      </UForm>
    </template>
  </UModal>
</template>

<script setup lang="ts">
import type { DialogStatus } from "~/composables/useDialogSubmit";

defineProps<{ status: DialogStatus }>();
const emit = defineEmits<{ submit: [inviteCode: string]; close: [] }>();
const form = reactive({ inviteCode: "" });

function validate() {
  return form.inviteCode.trim()
    ? []
    : [{ name: "inviteCode", message: "Enter the invite code from your teacher." }];
}
</script>
