export function useItemSelection() {
  const mode = ref<"single" | "multiple" | null>(null);
  const selectedIds = ref(new Set<string>());

  function start(nextMode: "single" | "multiple") {
    selectedIds.value.clear();
    mode.value = nextMode;
  }

  function select(id: string) {
    if (!mode.value) return;
    if (mode.value === "single") selectedIds.value.clear();
    if (!selectedIds.value.delete(id)) selectedIds.value.add(id);
  }

  function cancel() {
    mode.value = null;
    selectedIds.value.clear();
  }

  return { mode, selectedIds, start, select, cancel };
}
