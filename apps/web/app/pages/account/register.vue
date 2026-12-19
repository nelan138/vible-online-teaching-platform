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
const toast = useToast();
const route = useRoute();
const { register } = useAuth();
const { status, submit } = useDialogSubmit("Could not create the account.");

async function onFormSubmit(input: { email: string; password: string; role: "student" | "teacher" }) {
   if (await submit(() => register(input))) {
      await navigateTo(safeRedirect(route.query.redirect));
   }
}

function onGoogleSignUp() {
   toast.add({ title: "Google sign-up is not available yet", description: "Use your email and password." });
}
</script>
