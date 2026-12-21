<template>
   <UHeader :title="title" to="/">
      <template #right>
         <UButton icon="lucide:bell" aria-label="Notifications" />

         <UColorModeButton />

         <UDropdownMenu
            :content="{
               align: 'end',
               side: 'bottom',
            }"
         >
            <UButton icon="lucide:user" aria-label="Account menu" class="border rounded-full p-1" />

            <template #content-bottom>
               <UButton
                  icon="lucide:log-out"
                  label="Sign out"
                  :disabled="!signedIn"
                  @click="emit('sign-out')"
               />

               <UButton
                  icon="lucide:arrow-up-right-from-circle"
                  label="My profile"
                  disabled
               />
            </template>
         </UDropdownMenu>
      </template>

      <UNavigationMenu :items="navigationItems" variant="link" />
   </UHeader>
</template>

<script setup lang="ts">
import type { NavigationMenuItem } from "@nuxt/ui";

const emit = defineEmits<{ "sign-out": [] }>();

defineProps<{
   title: string;
   signedIn?: boolean;
}>();

const route = useRoute();

function isActive(path: string) {
   return route.path === path || route.path.startsWith(path + "/");
}

const navigationItems = computed<NavigationMenuItem[]>(() => [
   {
      label: "Dashboard",
      to: "/user/dashboard",
      active: isActive("/user/dashboard"),
   },
   {
      label: "Courses",
      to: "/user/courses",
      active: isActive("/user/courses"),
   },
   {
      label: "Notifications",
      disabled: true,
   },
   {
      label: "Profile",
      disabled: true,
   },
]);

/* *** */
</script>
