<template>
   <div class="overflow-x-clip">
      <VHeader title="Vible" :signed-in="Boolean(user)" @sign-out="signOut" />

      <UMain>
         <slot />
      </UMain>

      <VFooter />
   </div>
</template>

<script setup lang="ts">
// overflow-x-clip (not hidden): it stops the full-bleed hero (100vw) from scrolling
// sideways but, unlike hidden, keeps the sticky header working.
const { user, logout } = useAuth();
const toast = useToast();
const signingOut = ref(false);

async function signOut() {
   if (signingOut.value) return;
   signingOut.value = true;
   try {
      await logout();
   } catch (error) {
      toast.add({
         title: "Could not sign out. Please try again.",
         description: error instanceof Error ? error.message : undefined,
         color: "error",
      });
   } finally {
      signingOut.value = false;
   }
}
</script>
