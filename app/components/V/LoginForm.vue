<template>
   <UContainer>
      <UPageCard orientation="horizontal" class="mx-auto max-w-4xl">
         <template #body>
            <NuxtImg
               src="/img/form-banner.png"
               alt=""
               class="rounded-lg object-cover"
            />
         </template>

         <div>
            <h1 class="mb-12 flex justify-center text-heading-1">Login</h1>

            <UForm
               :state="state"
               method="post"
               class="space-y-4"
               @submit="emit('submit', { ...$event.data })"
            >
               <UFormField label="Email" name="email" required>
                  <UInput
                     v-model="state.email"
                     type="email"
                     autocomplete="username"
                     required
                     class="w-full"
                  />
               </UFormField>

               <UFormField label="Password" name="password" required>
                  <UInput
                     v-model="state.password"
                     type="password"
                     autocomplete="current-password"
                     required
                     class="w-full"
                  />
               </UFormField>

               <p v-if="errorMessage" role="alert" class="text-sm text-error">
                  {{ errorMessage }}
               </p>

               <UButton
                  block
                  type="submit"
                  variant="solid"
                  color="primary"
                  class="mt-4"
                  :loading="loading"
                  >Log in</UButton
               >

               <USeparator> or </USeparator>

               <UButton
                  type="button"
                  icon="logos:google-icon"
                  variant="outline"
                  block
                  class="py-4 bg-elevated"
                  @click="emit('googleSignIn')"
               >
                  Log in with Google
               </UButton>
            </UForm>

            <p class="text-center mt-4">
               if you don't have an account,
               <NuxtLink class="text-link text-info" :to="{ path: '/account/register', query: $route.query }">
                  register here
               </NuxtLink>
            </p>
         </div>
      </UPageCard>
   </UContainer>
</template>

<script setup lang="ts">
const state = reactive({ email: "", password: "" });

defineProps<{ loading?: boolean; errorMessage?: string }>();

const emit = defineEmits<{
   submit: [credentials: typeof state];
   googleSignIn: [];
}>();
</script>
