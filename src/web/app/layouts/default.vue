<template>
   <div class="overflow-x-clip" :class="{ '[--ui-container:100%]': isCoursePage }">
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
const route = useRoute();
const isCoursePage = computed(() => route.path.startsWith("/courses/"));
const { user, logout } = useAuth();
const toast = useAppToast();
const signingOut = ref(false);

async function signOut() {
   if (signingOut.value) return;
   signingOut.value = true;
   try {
      await logout();
   } catch (error) {
      toast.error("Could not sign out. Please try again.", error);
   } finally {
      signingOut.value = false;
   }
}
</script>
