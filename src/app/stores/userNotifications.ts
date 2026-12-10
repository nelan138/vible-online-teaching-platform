import type { Notification } from "#shared/types/notification";
import { notifications } from "~/data/temp/notifications";
import { byId, removeWhere } from "./internal/helpers";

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
