<template>
   <UDropdownMenu
      class="fixed right-4 bottom-4 z-100 sm:right-6 sm:bottom-6"
      :ui="{ content: 'floating-menu-content overflow-visible bg-transparent shadow-none ring-0 data-[state=open]:animate-none data-[state=closed]:animate-none' }"
      :content="{
         align: 'end',
         side: 'top',
      }"
   >
      <template #content-top>
         <div
            :ref="setItemDelays"
            class="menu-actions flex flex-col items-end gap-2 *:rounded-full *:bg-default *:px-4 *:py-2.5 *:shadow-md *:ring *:ring-default *:hover:bg-elevated"
         >
            <slot />
         </div>
      </template>

      <template #default="{ open }">
         <UButton
            icon="lucide:plus"
            title="Actions"
            color="neutral"
            variant="solid"
            size="xl"
            class="size-12 justify-center rounded-full shadow-md"
            :ui="{ leadingIcon: ['motion-safe:transition-transform duration-200', open && '-rotate-45'] }"
         />
      </template>
   </UDropdownMenu>
</template>

<script setup lang="ts">
function setItemDelays(container: unknown) {
   if (!(container instanceof HTMLElement)) return;

   const items = Array.from(container.children);
   const lastIndex = Math.max(0, items.length - 1);
   container.closest<HTMLElement>(".floating-menu-content")?.style
      .setProperty("--last-delay", `${lastIndex * 55}ms`);

   items.forEach((item, index) => {
      if (item instanceof HTMLElement) {
         item.style.setProperty("--enter-delay", `${(lastIndex - index) * 55}ms`);
         item.style.setProperty("--exit-delay", `${index * 55}ms`);
      }
   });
}
</script>

<style scoped>
@media (prefers-reduced-motion: no-preference) {
   :global(.floating-menu-content) {
      --action-duration: 280ms;
   }

   /* Reka waits for the content animation before unmounting the menu. */
   :global(.floating-menu-content[data-state="closed"]) {
      animation: menu-close calc(var(--action-duration) + var(--last-delay, 0ms)) linear;
      pointer-events: none;
   }

   .menu-actions > :deep(*) {
      animation: action-enter var(--action-duration) ease-out var(--enter-delay, 0ms) backwards;
   }

   [data-state="closed"] .menu-actions > :deep(*) {
      animation: action-exit var(--action-duration) ease-in var(--exit-delay, 0ms) both;
   }
}

@keyframes action-exit {
   to {
      opacity: 0;
      transform: translateY(0.75rem);
   }
}

@keyframes menu-close {
   from, to { opacity: 1; }
}

@keyframes action-enter {
   from {
      opacity: 0;
      transform: translateY(0.75rem);
   }
   to {
      opacity: 1;
      transform: none;
   }
}
</style>
