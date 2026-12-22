<template>
   <div class="flex items-center gap-3 px-2 py-4">
      <UIcon :name="fileIcon" class="size-6 shrink-0" aria-hidden="true" />

      <div class="flex min-w-0 flex-1 flex-col gap-1">
         <button
            type="button"
            class="cursor-pointer text-start text-link wrap-anywhere underline disabled:cursor-wait"
            :disabled="downloading"
            :aria-busy="downloading"
            @click="emit('download', file)"
         >{{ file.name }}</button>

         <USeparator />
      </div>
   </div>
</template>

<script setup lang="ts">
const props = defineProps<{ file: Attachment; downloading?: boolean }>();
const emit = defineEmits<{ download: [file: Attachment] }>();

const iconsByMimeType: Record<string, string> = {
   "text/plain": "lucide:file-text",
   "application/zip": "lucide:file-archive",
   "application/pdf": "lucide:file-text",
   "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": "lucide:file-spreadsheet",
   "image/png": "lucide:file-image",
   "image/jpeg": "lucide:file-image",
   "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "lucide:file-pen",
};

const fileIcon = computed(() => iconsByMimeType[props.file.mimeType] ?? "lucide:file");
</script>
