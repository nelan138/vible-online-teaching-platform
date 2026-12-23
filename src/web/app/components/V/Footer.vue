<template>
   <UFooter
      :ui="{
         top: 'mt-24 pt-5 pb-0 lg:pt-5 lg:pb-0',
         container: 'max-w-none lg:py-6',
         center: 'hidden',
         right: 'gap-2 lg:pe-14',
      }"
   >
      <template #top>
         <USeparator />
      </template>

      <template #left>
         <p class="text-muted text-sm">
            Published under <span class="text-highlighted">MIT License</span>
         </p>
      </template>

      <template #right>
         <UButton
            to="https://github.com/nelan138/vible-online-teaching-platform"
            title="GitHub"
            target="_blank"
         >
            <UIcon name="logos:github-icon" class="footer-mark size-5" />
         </UButton>
         <UButton to="https://discord.gg/g9xv36VByq" title="Discord" target="_blank">
            <UIcon name="logos:discord-icon" class="footer-mark size-5" />
         </UButton>
      </template>
   </UFooter>
</template>

<style scoped>
.footer-mark {
   filter: brightness(0) opacity(0.75);
}

.dark .footer-mark {
   filter: brightness(0) invert(1) opacity(0.8);
}
</style>
