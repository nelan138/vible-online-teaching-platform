<template>
  <section aria-labelledby="participants">
    <h1 id="participants" class="text-heading-1">Participants</h1>
    <p v-if="loading" role="status">Loading participants…</p>
    <div v-else-if="loadError" role="alert" class="space-y-3">
      <p class="text-error">{{ loadError }}</p>
      <UButton label="Retry" @click="loadRoster" />
    </div>
    <div v-else-if="!owner" class="space-y-4">
      <div>
        <h2 class="font-semibold">Teacher</h2>
        <p class="wrap-anywhere">{{ details.course?.teacherName }}</p>
      </div>
      <div>
        <h2 class="font-semibold">Students ({{ store.participants.length }})</h2>
        <ul class="divide-y divide-default">
          <li v-for="student in store.participants" :key="student.studentId" class="py-2 wrap-anywhere">
            {{ student.studentName }}
            <span v-if="student.studentId === user.id" class="text-muted">(you)</span>
          </li>
        </ul>
      </div>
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

const route = useRoute();
const courseId = String(route.params.courseId);
const user = route.meta.user;
const details = useCourseDetailsStore();
const owner = computed(() => details.course?.teacherId === user.id);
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
    if (owner.value) await store.load(courseId);
    else await store.loadParticipants(courseId);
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
