<template>
   <div class="overflow-x-clip">
      <VHeader title="Vible" :signed-in="Boolean(user)" @sign-out="logout" />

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
</script>
