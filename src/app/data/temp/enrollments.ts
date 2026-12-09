import { courses } from "./courses";
import { users } from "./user";

type Roster = { approved: string[]; pending: string[]; rejected: string[] };

const rosters: Record<string, Roster> = {
   // Web Development
   "6c446688-4800-47fb-86a1-974fa73c5fcb": { approved: ["3", "4", "5", "6", "7", "2", "18"], pending: [], rejected: [] },
   // Database Design
   "2da9fc54-2348-485a-801d-fcca7494018b": { approved: ["4", "5", "6", "7", "8", "19"], pending: ["9"], rejected: [] },
   // Programming Fundamentals
   "e7642691-c911-4596-b424-d9244876e69b": { approved: ["5", "6", "7", "8", "9", "20"], pending: ["2"], rejected: [] },
   // Interface Design
   "f8e6612f-d799-4a33-a666-47b537d23260": { approved: ["6", "7", "8", "9", "10", "21"], pending: [], rejected: ["11"] },
   // Data Analysis
   "d451d6a2-f774-46cd-b1ac-abe7fe0062c1": { approved: ["7", "8", "9", "10", "11", "22"], pending: [], rejected: ["2"] },
   // Software Testing
   "01af6f25-efd8-4258-83d7-0e807e268b26": { approved: ["8", "9", "10", "11", "3", "23"], pending: ["4"], rejected: [] },
   // Computer Networks
   "38319447-2414-4ab7-9efa-d795c1bb5e7d": { approved: ["9", "10", "11", "3", "4", "2", "24"], pending: [], rejected: [] },
   // Photography
   "c7f1440a-dc33-4ab9-8b14-024355000000": { approved: ["10", "11", "3", "4", "5", "2", "25"], pending: [], rejected: ["6"] },
   // Technical Writing
   "c7f1440a-dc33-4ab9-8b14-024355000001": { approved: ["11", "3", "4", "5", "6", "2", "26"], pending: [], rejected: [] },
   // Project Planning
   "c7f1440a-dc33-4ab9-8b14-024355000002": { approved: ["3", "4", "5", "6", "7", "2", "27"], pending: ["8"], rejected: [] },
};

export const enrollments: Enrollment[] = courses.flatMap(course => {
   const roster = rosters[course.id]!;
   return (["approved", "pending", "rejected"] as const).flatMap(status =>
      roster[status].map((id): Enrollment => {
         const student = users.find(user => user.id === id)!;
         return {
            courseId: course.id,
            courseName: course.name,
            description: course.description,
            teacherId: course.teacherId,
            teacherName: course.teacherName,
            studentId: student.id,
            studentName: student.name,
            studentEmail: student.email,
            ...(status === "approved"
               ? { status, enrolledAt: "2026-09-01T09:00:00Z" }
               : { status, enrolledAt: null }),
         };
      }),
   );
});
