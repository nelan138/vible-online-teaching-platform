<template>
   <UContainer>
      <UPageCard orientation="horizontal" reverse class="mx-auto max-w-4xl">
         <template #body>
            <NuxtImg
               src="/img/form-banner.png"
               alt=""
               class="rounded-lg object-cover"
            />
         </template>

         <div>
            <h1 class="mb-12 flex justify-center text-heading-1">Register</h1>

            <UForm :state="state" method="post" class="space-y-4" @submit="submit">
               <UFormField label="Display name" name="name" hint="Optional">
                  <UInput
                     v-model="state.name"
                     autocomplete="nickname"
                     :maxlength="100"
                     class="w-full"
                  />
               </UFormField>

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
                     autocomplete="new-password"
                     required
                     minlength="8"
                     class="w-full"
                  />
               </UFormField>

               <UFormField label="I am a" name="role" required>
                  <URadioGroup
                     v-model="state.role"
                     orientation="horizontal"
                     :items="roles"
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
                  >Register</UButton
               >

               <USeparator> or </USeparator>

               <UButton
                  type="button"
                  icon="logos:google-icon"
                  variant="outline"
                  block
                  class="py-4 bg-elevated"
                  @click="emit('googleSignUp')"
               >
                  Sign up with Google
               </UButton>
            </UForm>

            <p class="text-center mt-4">
               Already have an account?
               <NuxtLink class="text-link text-info" :to="{ path: '/account/login', query: $route.query }">
                  log in here
               </NuxtLink>
            </p>
         </div>
      </UPageCard>
   </UContainer>
</template>

<script setup lang="ts">
import type { RegisterInput } from "#shared/schemas";

defineProps<{ loading?: boolean; errorMessage?: string }>();

const roles = [
   { label: "Student", value: "student" },
   { label: "Teacher", value: "teacher" },
];
const state = reactive<RegisterInput>({
   name: "",
   email: "",
   password: "",
   role: "student",
});
const emit = defineEmits<{
   submit: [credentials: RegisterInput];
   googleSignUp: [];
}>();

function submit() {
   const { name, ...credentials } = state;
   const displayName = name?.trim();
   emit("submit", displayName ? { ...credentials, name: displayName } : credentials);
}
</script>
