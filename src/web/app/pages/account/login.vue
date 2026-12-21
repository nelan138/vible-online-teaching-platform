<template>
  <VLoginForm
    class="mt-4"
    :loading="status.saving"
    :error-message="status.errorMessage"
    @submit="onFormSubmit"
    @google-sign-in="onGoogleSignIn"
  />
</template>

<script setup lang="ts">
const toast = useToast();
const route = useRoute();
const { login } = useAuth();
const { status, submit } = useDialogSubmit("Could not sign in.");

/* *** */

async function onFormSubmit(credentials: { email: string; password: string }) {
  if (await submit(() => login(credentials))) {
    await navigateTo(safeRedirect(route.query.redirect));
  }
}

function onGoogleSignIn() {
  toast.add({ title: "Google sign-in is not available yet", description: "Use your email and password." });
}
</script>
