/** The signed-in user and the session actions. Browser only. */
export function useAuth() {
   const user = useState<User | null>("auth-user", () => null);
   const api = useApi();

   async function login(credentials: { email: string; password: string }) {
      user.value = (await api<{ user: User }>("/api/auth/login", { method: "POST", body: credentials })).user;
      return user.value;
   }

   async function register(input: { email: string; password: string; role: "student" | "teacher" }) {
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
