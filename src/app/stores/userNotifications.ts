import type { Notification } from "#shared/types/notification";
import { byId, fixtures } from "./internal/fixtures";

const useUserNotificationsStore = defineStore("user-notifications", {
   state: () => ({ notifications: [] as Notification[] }),
   actions: {
      async load(recipientId: string) {
         this.notifications = fixtures().notifications.filter(row => row.recipientId === recipientId);
      },

      async delete(id: string) {
         const db = fixtures();
         byId(db.notifications, id);
         db.notifications = db.notifications.filter(row => row.id !== id);
         this.notifications = this.notifications.filter(row => row.id !== id);
      },
   },
});

export { useUserNotificationsStore };
