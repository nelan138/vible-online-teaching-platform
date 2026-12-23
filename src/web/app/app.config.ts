export default defineAppConfig({
   ui: {
      button: {
         defaultVariants: {
            variant: "ghost",
            color: "neutral",
         },
      },
      toast: {
         slots: {
            description: "text-toned wrap-anywhere",
         },
         variants: {
            color: {
               success: {
                  root: "bg-success-50 dark:bg-success-950 ring-success/30",
                  icon: "text-success-700 dark:text-success-400",
               },
               error: {
                  root: "bg-error-50 dark:bg-error-950 ring-error/30",
                  icon: "text-error-700 dark:text-error-400",
               },
               warning: {
                  root: "bg-warning-50 dark:bg-warning-950 ring-warning/30",
                  icon: "text-warning-700 dark:text-warning-400",
               },
               info: {
                  root: "bg-info-50 dark:bg-info-950 ring-info/30",
                  icon: "text-info-700 dark:text-info-400",
               },
            },
         },
      },
   },
});
