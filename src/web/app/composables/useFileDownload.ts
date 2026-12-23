import { reactive } from "vue";
import { useAppToast } from "./useAppToast";

export function useFileDownload() {
   const store = useCourseDetailsStore();
   const toast = useAppToast();
   const downloading = reactive(new Set<string>());

   async function download(file: Attachment) {
      if (downloading.has(file.id)) return;
      downloading.add(file.id);
      try {
         const blob = await store.download(file.id);
         const url = URL.createObjectURL(blob);
         try {
            const link = document.createElement("a");
            link.href = url;
            link.download = file.name;
            link.click();
         } finally {
            // Give the browser time to start reading the blob before releasing it.
            setTimeout(() => URL.revokeObjectURL(url), 1000);
         }
      } catch (error) {
         toast.error("Could not download the file", error);
      } finally {
         downloading.delete(file.id);
      }
   }

   return { download, downloading };
}
