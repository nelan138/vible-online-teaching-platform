import { contents } from "./contents";
import { courses } from "./courses";

export const assignments: Assignment[] = courses.flatMap(course =>
   contents.filter(item => item.courseId === course.id).map((lesson, index) => {
      const id = lesson.id + "-assignment";
      const createdAt = "2026-09-03T09:00:00Z";
      return {
         id,
         courseId: course.id,
         courseName: course.name,
         name: lesson.name + " — practical exercise",
         description: lesson.description + " Submit your work with a brief explanation.",
         createdAt,
         dueDate: new Date(Date.UTC(2026, 8, 10 + index * 7, 17)).toISOString(),
         allowLate: index < 3,
         files: [{
            id: id + "-brief",
            storageKey: `courses/${course.id}/assignments/${id}/brief.pdf`,
            name: lesson.name + " - Assignment brief.pdf",
            uploadedAt: createdAt,
            mimeType: "application/pdf",
            sizeBytes: 32128,
         }],
      };
   }),
);
