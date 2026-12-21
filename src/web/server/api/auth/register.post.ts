import { registerSchema } from "#shared/schemas";
import { register } from "../../services/auth";

export default defineEventHandler(async (event) => {
  const input = await parseBody(event, registerSchema);
  const { user, accessToken, refreshToken } = await register(
    useDb(event),
    input,
    getJwtSecrets(event).current,
  );
  setSessionCookies(event, accessToken, refreshToken);
  setResponseStatus(event, 201);
  return { user };
});
