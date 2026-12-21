<template>
  <UContainer>
    <VPageHero />
    <div class="flex flex-wrap justify-center gap-3 py-8">
      <UButton v-if="mounted && user" to="/user/dashboard" label="Open dashboard" color="primary" variant="solid" />
      <template v-else>
        <UButton to="/account/login" label="Log in" color="primary" variant="solid" />
        <UButton to="/account/register" label="Register" variant="outline" />
      </template>
    </div>
  </UContainer>
</template>

<script setup lang="ts">
const { user } = useAuth();
// The public page is server-rendered before the browser probes its session.
const mounted = ref(false);
onMounted(() => { mounted.value = true; });
</script>
