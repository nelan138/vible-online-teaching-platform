<template>
  <UContainer>
    <VPageHero />

    <h1 class="text-heading-1">My Courses</h1>

    <p v-if="loading" role="status">Loading courses…</p>
    <div v-else-if="loadError" class="space-y-3" role="alert">
      <p class="text-error">{{ loadError }}</p>
      <UButton label="Retry" @click="loadCourses" />
    </div>
    <UButton v-else-if="!cards.length" to="/user/courses" label="Go to My Courses" />
    <div v-else class="flex flex-col gap-4">
      <VCourseCard
        v-for="card in cards"
        :key="card.key"
        :to="card.to"
        :title="card.title"
        :description="card.description"
        :author="card.author"
      />
    </div>
  </UContainer>
</template>

<script setup lang="ts">

const route = useRoute();
const teacherCoursesStore = useTeacherCoursesStore();
const studentEnrollmentsStore = useStudentEnrollmentsStore();

const user = route.meta.user;

/* *** */

type Card = {
  key: string;
  to: string;
  title: string;
  description?: string;
  author: {
    name: string;
  };
};

const loading = ref(false);
const loadError = ref("");
async function loadCourses() {
  loading.value = true;
  loadError.value = "";
  try {
    if (user.role === "teacher") await teacherCoursesStore.load(user.id);
    else await studentEnrollmentsStore.load(user.id);
  } catch (error) {
    loadError.value = error instanceof Error ? error.message : "Could not load courses.";
  } finally {
    loading.value = false;
  }
}
void loadCourses();

const cards = computed<Card[]>(() => {
  if (user.role === "teacher") {
    return teacherCoursesStore.courses.map((course) => ({
      key: course.id,
      to: `/courses/${course.id}`,
      title: course.name,
      description: course.description,
      author: { name: course.teacherName },
    }));
  } else if (user.role === "student") {
    return studentEnrollmentsStore.enrollments
      .filter((enrollment) => enrollment.status === "approved")
      .map((enrollment) => ({
        key: enrollment.courseId,
        to: `/courses/${enrollment.courseId}`,
        title: enrollment.courseName,
        description: enrollment.description,
        author: { name: enrollment.teacherName },
      }));
  } else return [];
});
</script>
