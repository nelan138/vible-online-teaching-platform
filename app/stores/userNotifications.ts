import type { Notification } from "#shared/types/notification";

const useUserNotificationsStore = defineStore("user-notifications", {
   state: () => ({ notifications: [] as Notification[] }),
   actions: {
      /** The server lists the signed-in user's notifications. */
      async load() {
         this.notifications = await useApi()<Notification[]>("/api/notifications");
      },

      async delete(id: string) {
         await useApi()(`/api/notifications/${id}`, { method: "DELETE" });
         this.notifications = this.notifications.filter(row => row.id !== id);
      },
   },
});

export { useUserNotificationsStore };
