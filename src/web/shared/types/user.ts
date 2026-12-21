import type { UserRole } from "../auth";

export type User = {
   id: string; // uuid
   name: string;
   email: string;
   bio: string | null;
   avatarUrl: string | null;
   role: UserRole;
};
