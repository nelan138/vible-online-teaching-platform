import { reactive } from "vue";

export interface DialogStatus {
  saving: boolean;
  errorMessage: string;
}

export function useDialogSubmit(fallbackMessage: string) {
  const status = reactive<DialogStatus>({ saving: false, errorMessage: "" });

  async function submit(save: () => Promise<unknown>) {
    if (status.saving) return false;
    status.saving = true;
    status.errorMessage = "";
    try {
      await save();
      return true;
    } catch (error) {
      status.errorMessage = error instanceof Error ? error.message : fallbackMessage;
      return false;
    } finally {
      status.saving = false;
    }
  }

  return { status, submit };
}
