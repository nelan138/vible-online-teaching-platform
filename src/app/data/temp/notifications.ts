import type { Notification } from "../../../shared/types/notification";
import { student, teacher } from "./user";

export const notifications: Notification[] = [
   { id: "notice-1", recipientId: teacher.id, title: "Enrollment request", body: "There is a pending request for Database Design.", sentAt: "2026-09-02T09:00:00Z" },
   { id: "notice-2", recipientId: teacher.id, title: "Forum question", body: "A student asked about the Web Development exercise.", sentAt: "2026-09-04T11:05:00Z" },
   { id: "notice-3", recipientId: teacher.id, title: "Submissions ready", body: "Web Development submissions are ready to review.", sentAt: "2026-09-10T19:15:00Z" },
   { id: "notice-4", recipientId: student.id, title: "Enrollment approved", body: "You have joined Photography.", sentAt: "2026-09-01T09:05:00Z" },
   { id: "notice-5", recipientId: student.id, title: "New materials", body: "The first Technical Writing materials are available.", sentAt: "2026-09-02T09:05:00Z" },
   { id: "notice-6", recipientId: student.id, title: "Course reminder", body: "Check the Project Planning assignment brief before starting your work.", sentAt: "2026-09-04T10:30:00Z" },
];
