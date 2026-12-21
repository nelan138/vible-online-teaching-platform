import { listNotifications } from "../../services/notifications";

export default defineEventHandler((event) => {
  const user = requireUser(event);
  return listNotifications(useDb(event), user);
});
