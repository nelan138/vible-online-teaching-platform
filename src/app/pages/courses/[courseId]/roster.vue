<template>
   <UContainer>
      <UPageHeader title="Roster" />

      <UTable :data="store.enrollments" :columns="columns">
         <template #actions-cell="{ row }">
            <UDropdownMenu
               :items="[
                  ...(row.original.status === 'pending'
                     ? [{ label: 'Approve' }, { label: 'Reject' }]
                     : [{ label: 'Remove' }]),
               ]"
               :content="{ align: 'end' }"
            >
               <UButton icon="lucide:ellipsis-vertical" />
            </UDropdownMenu>
         </template>
      </UTable>
   </UContainer>
</template>

<script setup lang="ts">
import type { TableColumn } from "@nuxt/ui";

const route = useRoute();
const store = useCourseEnrollmentsStore();
const columns: TableColumn<Enrollment>[] = [
   { accessorKey: "studentName", header: "Student" },
   { accessorKey: "studentEmail", header: "Email" },
   { accessorKey: "status", header: "Enrollment status" },
   { id: "actions", header: "Actions" },
];

onMounted(() => {
   store.loadEnrollments(route.params.courseId as string);
});
</script>
