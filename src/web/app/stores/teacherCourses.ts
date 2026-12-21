import { beginLoad } from "../utils/latestLoad";
type NewCourse = Pick<Course, "name" | "description">;

const useTeacherCoursesStore = defineStore("teacher-courses", {
   state: () => ({ teacherId: null as string | null, courses: [] as Course[] }),
   actions: {
      /** The server lists the signed-in teacher's courses; `teacherId` only labels the cache. */
      async load(teacherId: string) {
         const current = beginLoad(this);
         if (this.teacherId !== teacherId) this.courses = [];
         this.teacherId = teacherId;
         const rows = await useApi()<Course[]>("/api/courses");
         if (current()) this.courses = rows;
      },

      async add(params: NewCourse) {
         const course = await useApi()<Course>("/api/courses", { method: "POST", body: params });
         this.courses.push(course);
         return course;
      },

      async update(id: string, params: Partial<NewCourse>) {
         const course = await useApi()<Course>(`/api/courses/${id}`, { method: "PATCH", body: params });
         const index = this.courses.findIndex(row => row.id === id);
         if (index !== -1) this.courses[index] = course;
         return course;
      },

      async delete(id: string) {
         await useApi()(`/api/courses/${id}`, { method: "DELETE" });
         this.courses = this.courses.filter(row => row.id !== id);
      },
   },
});

export { useTeacherCoursesStore };
