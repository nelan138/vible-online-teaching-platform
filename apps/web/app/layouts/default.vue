<template>
   <div>
      <VHeader title="Vible" :signed-in="Boolean(user)" @sign-out="logout" />

      <UMain>
         <slot />
      </UMain>

      <VFooter />
   </div>
</template>

<script setup lang="ts">
const { user, logout } = useAuth();
</script>
