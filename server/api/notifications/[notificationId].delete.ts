import { deleteNotification } from "../../services/notifications";

export default defineEventHandler(async (event) => {
  const user = requireUser(event);
  await deleteNotification(useDb(event), user, uuidParam(event, "notificationId"));
  return sendNoContent(event);
});
