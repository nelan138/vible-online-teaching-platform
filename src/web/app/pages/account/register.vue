<template>
   <VRegisterForm
      class="mt-4"
      :loading="status.saving"
      :error-message="status.errorMessage"
      @submit="onFormSubmit"
      @google-sign-up="onGoogleSignUp"
   />
</template>

<script setup lang="ts">
import type { RegisterInput } from "#shared/schemas";

const toast = useToast();
const route = useRoute();
const { register } = useAuth();
const { status, submit } = useDialogSubmit("Could not create the account.");

async function onFormSubmit(input: RegisterInput) {
   if (await submit(() => register(input))) {
      await navigateTo(safeRedirect(route.query.redirect));
   }
}

function onGoogleSignUp() {
   toast.add({ title: "Google sign-up is not available yet", description: "Use your email and password." });
}
</script>
