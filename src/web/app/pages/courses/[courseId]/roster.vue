<template>
  <section aria-labelledby="participants">
    <h1 id="participants" class="text-heading-1">Participants</h1>
    <p v-if="loading" role="status">Loading participants…</p>
    <div v-else-if="loadError" role="alert" class="space-y-3">
      <p class="text-error">{{ loadError }}</p>
      <UButton label="Retry" @click="loadRoster" />
    </div>
    <UTable v-else :data="store.enrollments" :columns="columns" empty="No enrollment requests yet.">
      <template #actions-cell="{ row }">
        <UDropdownMenu :items="actionsFor(row.original)" :content="{ align: 'end' }">
          <UButton
            icon="i-lucide-ellipsis-vertical"
            :aria-label="`Actions for ${row.original.studentName}`"
            :disabled="busy.has(row.original.studentId)"
          />
        </UDropdownMenu>
      </template>
    </UTable>
  </section>
</template>

<script setup lang="ts">
import type { TableColumn } from "@nuxt/ui";

definePageMeta({ teacherOnly: true });
const courseId = String(useRoute().params.courseId);
const store = useCourseEnrollmentsStore();
const toast = useToast();
const busy = reactive(new Set<string>());
const loading = ref(false);
const loadError = ref("");
const columns: TableColumn<Enrollment>[] = [
  { accessorKey: "studentName", header: "Student" },
  { accessorKey: "studentEmail", header: "Email" },
  { accessorKey: "status", header: "Enrollment status" },
  { id: "actions", header: "Actions" },
];

async function loadRoster() {
  loading.value = true;
  loadError.value = "";
  try {
    await store.load(courseId);
  } catch (error) {
    loadError.value = error instanceof Error ? error.message : "Could not load participants.";
  } finally {
    loading.value = false;
  }
}

function actionsFor(row: Enrollment) {
  const { studentId } = row;
  async function run(action: "approve" | "reject" | "delete") {
    if (busy.has(studentId)) return;
    busy.add(studentId);
    try {
      await store[action](courseId, studentId);
    } catch (error) {
      toast.add({
        title: "Could not update enrollment",
        description: error instanceof Error ? error.message : undefined,
        color: "error",
      });
    } finally {
      busy.delete(studentId);
    }
  }
  return row.status === "pending"
    ? [
        { label: "Approve", onSelect: () => run("approve") },
        { label: "Reject", onSelect: () => run("reject") },
      ]
    : [{ label: "Remove", onSelect: () => run("delete") }];
}

void loadRoster();
</script>
