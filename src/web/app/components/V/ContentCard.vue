<template>
  <UCard class="overflow-hidden" :ui="{ body: 'p-0 sm:p-0' }">
    <UCollapsible :default-open="true">
      <template #default="{ open }">
        <div class="flex flex-wrap items-center gap-4 px-4 py-4 sm:px-6">
          <UButton
            icon="lucide:chevron-right"
            :ui="{
              leadingIcon: [
                'motion-safe:transition-transform',
                open && 'rotate-90',
              ],
            }"
            :title="title"
            class="rounded-full"
            size="xl"
            color="primary"
          />

          <div class="min-w-0 grow basis-48 wrap-anywhere">
            <h2 class="text-xl font-bold">{{ title }}</h2>

            <p v-if="open" class="text-muted">{{ description }}</p>
          </div>

          <div
            v-if="$slots['header-actions']"
            class="flex flex-wrap items-center gap-2"
            @click.stop
          >
            <slot name="header-actions" />
          </div>
        </div>
      </template>

      <template #content>
        <div v-if="$slots.default" class="border-t border-default p-4 sm:p-6">
          <slot />
        </div>

        <div v-if="$slots['footer']" class="border-t border-default p-4 sm:p-6">
          <slot name="footer" />
        </div>
      </template>
    </UCollapsible>
  </UCard>
</template>

<script setup lang="ts">
defineProps<{
  title: string;
  description?: string;
}>();
</script>
