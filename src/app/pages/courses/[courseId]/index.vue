<template>
   <UPage>
      <UPageHeader :title="courseName" />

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
         <UPageAside>
            <UContentToc
               highlight
               highlight-color="primary"
               highlight-variant="circuit"
               :title="courseName"
               :links="tocLinks"
            />
         </UPageAside>
      </template>

      <h1 id="content" class="text-heading-1">Content</h1>

      <template v-for="content in contentsStore.contents" :key="content.id">
         <VContentCard
            :id="`content-${content.id}`"
            :title="content.name"
            :description="content.description"
            class="mb-4"
         >
            <template #header-actions>
               <UButton icon="lucide:file-plus" label="Attach files" />
               <UButton icon="lucide:ellipsis-vertical" />
            </template>

            <VFile v-for="file in content.files" :key="file.id" :file="file" />
         </VContentCard>
      </template>
   </UPage>
</template>

<script setup lang="ts">
import type { ContentTocLink } from "@nuxt/ui";
const courseName = computed(() => contentsStore.contents[0]?.courseName);
const contentsStore = useCourseContentsStore();
const route = useRoute();
const user = route.meta.user;
const teacherCoursesStore = useTeacherCoursesStore();
const studentEnrollmentsStore = useStudentEnrollmentsStore();

/* *** */

const tocLinks = computed<ContentTocLink[]>(() => [
   {
      id: "content",
      depth: 2,
      text: "Content",
      children: contentsStore.contents.map((content) => ({
         id: `content-${content.id}`,
         depth: 3,
         text: content.name,
      })),
   },
]);

const navLinks = computed(() => {
   const path = `/courses/${route.params.courseId}`;
   return [
      {
         title: "Current course",
         path,
         children: [
            { title: "Content", path, exact: true },
            { title: "Participants", path: `${path}/roster` },
            { title: "Announcements", path: `${path}/announcements` },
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

/* *** */

onMounted(() => {
   if (user.role === "teacher") {
      teacherCoursesStore.loadCourses(user.id);
   } else {
      studentEnrollmentsStore.loadEnrollments(user.id);
   }
});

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
</script>
