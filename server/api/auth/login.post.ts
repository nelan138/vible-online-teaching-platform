import { loginSchema } from "#shared/schemas";
import { login } from "../../services/auth";

export default defineEventHandler(async (event) => {
  const input = await parseBody(event, loginSchema);
  const { user, accessToken, refreshToken } = await login(
    useDb(event),
    input,
    getJwtSecrets(event).current,
  );
  setSessionCookies(event, accessToken, refreshToken);
  return { user };
});
