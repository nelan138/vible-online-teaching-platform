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
      try {
         await api("/api/auth/logout", { method: "POST" });
      } finally {
         user.value = null;
         clearNuxtState();
         await navigateTo("/account/login");
      }
   }

   return { user, login, register, logout };
}
