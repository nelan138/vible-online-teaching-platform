import { fileExtension, findUploadType } from "#shared/upload";

/** `$fetch` with the CSRF header, one shared refresh on 401 and readable errors. */
export function useApi() {
   return useNuxtApp().$api;
}

/**
 * PUTs the raw bytes of a file (ADR-004 section 1). The browser sets
 * `Content-Length` from the `File`; the name travels percent-encoded.
 */
export function uploadFile<T>(url: string, file: File) {
   const mimeType = !file.type || file.type === "application/octet-stream"
      ? findUploadType(fileExtension(file.name))?.mimeTypes[0] ?? "application/octet-stream"
      : file.type;
   return useApi()<T>(url, {
      method: "PUT",
      body: file,
      headers: {
         "Content-Type": mimeType,
         "X-File-Name": encodeURIComponent(file.name),
      },
   });
}

/** Upload course files in order and return the IDs used by materials and assignments. */
export async function uploadCourseFiles(courseId: string, files: File[]) {
   const ids: string[] = [];
   for (const file of files) {
      ids.push((await uploadFile<Attachment>(`/api/courses/${courseId}/attachments`, file)).id);
   }
   return ids;
}
