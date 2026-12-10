<template>
  <UPage>
    <template #left>
      <UPageAside>
        <UContentNavigation
          :navigation="navLinks"
          :collapsible="false"
          variant="link"
          highlight
          class="px-8"
        />
      </UPageAside>
    </template>

    <template #right>
      <UPageAside />
    </template>

    <UPageHeader title="Roster" />

    <UTable :data="store.enrollments" :columns="columns">
      <template #actions-cell="{ row }">
        <UDropdownMenu
          :items="actionsFor(row.original)"
          :content="{ align: 'end' }"
        >
          <UButton icon="lucide:ellipsis-vertical" />
        </UDropdownMenu>
      </template>
    </UTable>
  </UPage>
</template>

<script setup lang="ts">
import type { TableColumn } from "@nuxt/ui";

const route = useRoute();
const store = useCourseEnrollmentsStore();
const details = useCourseDetailsStore();
const columns = computed<TableColumn<Enrollment>[]>(() => [
  { accessorKey: "studentName", header: "Student" },
  { accessorKey: "studentEmail", header: "Email" },
  { accessorKey: "status", header: "Enrollment status" },
  ...(route.meta.user.id === details.course?.teacherId
    ? [{ id: "actions", header: "Actions" }]
    : []),
]);

function actionsFor(row: Enrollment) {
  const { courseId, studentId } = row;
  return row.status === "pending"
    ? [
        {
          label: "Approve",
          onSelect: () => store.approve(courseId, studentId),
        },
        { label: "Reject", onSelect: () => store.reject(courseId, studentId) },
      ]
    : [{ label: "Remove", onSelect: () => store.delete(courseId, studentId) }];
}

watch(
  () => route.params.courseId,
  (id) => {
    if (typeof id === "string") store.load(id);
  },
  { immediate: true },
);

const user = route.meta.user;
const teacherCoursesStore = useTeacherCoursesStore();
const studentEnrollmentsStore = useStudentEnrollmentsStore();

if (user.role === "teacher") {
  await teacherCoursesStore.load(user.id);
} else {
  await studentEnrollmentsStore.load(user.id);
}

const courseLinks = computed(() => {
  if (user.role === "teacher") {
    return teacherCoursesStore.courses.map((course) => ({
      title: course.name,
      path: `/courses/${course.id}`,
    }));
  }

  return studentEnrollmentsStore.enrollments
    .filter((enrollment) => enrollment.status === "approved")
    .map((enrollment) => ({
      title: enrollment.courseName,
      path: `/courses/${enrollment.courseId}`,
    }));
});

const navLinks = computed(() => {
  const path = `/courses/${route.params.courseId}`;
  return [
    {
      title: "Current course",
      path,
      children: [
        { title: "Content", path, exact: true },
        { title: "Participants", path: `${path}/roster` },
        { title: "Forum", path: `${path}/forum` },
      ],
    },
    { title: "Explore", path: "/user/courses", children: courseLinks.value },
    {
      title: "Go back",
      path: "/user/dashboard",
      children: [
        { title: "Dashboard", path: "/user/dashboard" },
        { title: "My courses", path: "/user/courses" },
      ],
    },
  ].filter((group) => group.children.length > 0);
});
</script>
