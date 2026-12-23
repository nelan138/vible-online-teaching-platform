export function useAppToast() {
   const toast = useToast();
   const { icons } = useAppConfig().ui;

   function show(color: "success" | "error" | "warning" | "info", title: string, description?: string) {
      toast.add({ title, description, color, icon: icons[color] });
   }

   return {
      success: (title: string, description?: string) => show("success", title, description),
      error: (title: string, cause?: unknown) => show("error", title, cause instanceof Error ? cause.message : undefined),
      warning: (title: string) => show("warning", title),
      info: (title: string, description?: string) => show("info", title, description),
   };
}
