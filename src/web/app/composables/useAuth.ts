import type { LoginInput, RegisterInput } from "#shared/schemas";

/** The signed-in user and the session actions. Browser only. */
export function useAuth() {
   const user = useState<User | null>("auth-user", () => null);
   const api = useApi();

   async function login(credentials: LoginInput) {
      user.value = (await api<{ user: User }>("/api/auth/login", { method: "POST", body: credentials })).user;
      return user.value;
   }

   async function register(input: RegisterInput) {
      user.value = (await api<{ user: User }>("/api/auth/register", { method: "POST", body: input })).user;
      return user.value;
   }

   async function logout() {
      await api("/api/auth/logout", { method: "POST" });
      user.value = null;
      // A fresh app prevents cached records from surviving an account switch.
      await navigateTo("/account/login", { external: true, replace: true });
   }

   return { user, login, register, logout };
}
