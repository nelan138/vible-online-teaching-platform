import { courses } from "./courses";
import { assignments } from "./assignments";
import { enrollments } from "./enrollments";

export const discussionPosts: DiscussionPost[] = courses.flatMap(course => {
   const exercise = assignments.find(item => item.courseId === course.id);
   if (!exercise) return [];

   const roster = enrollments.filter(row => row.courseId === course.id && row.status === "approved");
   const instructor = { id: course.teacherId, name: course.teacherName };
   const classmates = roster.map(row => ({ id: row.studentId, name: row.studentName }));
   const messages = [
      { author: instructor, body: `Welcome to ${course.name}! The first exercise is ready.`, parent: null },
      { author: classmates[0]!, body: "Thanks! I found the assignment brief.", parent: 1 },
      { author: classmates[1]!, body: `For “${exercise.name}”, should we explain our process?`, parent: null },
      { author: instructor, body: "Yes, include a short explanation alongside your work.", parent: 3 },
      { author: classmates[2]!, body: "I added mine at the end of the document.", parent: 3 },
      { author: classmates[3]!, body: "Would anyone like to compare approaches before the deadline?", parent: null },
   ];

   return messages.map(({ author, body, parent }, index) => ({
      id: `${course.id}-post-${index + 1}`,
      courseId: course.id,
      userId: author.id,
      userName: author.name,
      parentPostId: parent === null ? null : `${course.id}-post-${parent}`,
      body,
      postedAt: new Date(Date.UTC(2026, 8, 4, 9 + index)).toISOString(),
   }));
});
