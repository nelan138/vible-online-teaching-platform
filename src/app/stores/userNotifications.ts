import type { Notification } from "#shared/types/notification";
import { notifications } from "~/data/temp/notifications";

function byId<T extends { id: string }>(rows: T[], id: string): T {
   const row = rows.find(item => item.id === id);
   if (!row) throw new Error(`Record not found: ${id}`);
   return row;
}

function removeWhere<T>(rows: T[], matches: (row: T) => boolean) {
   for (let i = rows.length - 1; i >= 0; i--) {
      if (matches(rows[i]!)) rows.splice(i, 1);
   }
}

const useUserNotificationsStore = defineStore("user-notifications", {
   state: () => ({ notifications: [] as Notification[] }),
   actions: {
      async load(recipientId: string) {
         this.notifications = notifications.filter(row => row.recipientId === recipientId);
      },

      async delete(id: string) {
         byId(notifications, id);
         removeWhere(notifications, row => row.id === id);
         this.notifications = this.notifications.filter(row => row.id !== id);
      },
   },
});

export { useUserNotificationsStore };
