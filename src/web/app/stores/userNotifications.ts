import { beginLoad } from "../utils/latestLoad";
import type { Notification } from "#shared/types/notification";

const useUserNotificationsStore = defineStore("user-notifications", {
   state: () => ({ notifications: [] as Notification[] }),
   actions: {
      /** The server lists the signed-in user's notifications. */
      async load() {
         const current = beginLoad(this);
         this.notifications = [];
         const rows = await useApi()<Notification[]>("/api/notifications");
         if (current()) this.notifications = rows;
      },

      async delete(id: string) {
         await useApi()(`/api/notifications/${id}`, { method: "DELETE" });
         this.notifications = this.notifications.filter(row => row.id !== id);
      },
   },
});

export { useUserNotificationsStore };
