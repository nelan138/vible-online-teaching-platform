<template>
  <UContainer>
    <h1 class="text-heading-1">Notifications</h1>
    <p v-if="loading" role="status">Loading notifications…</p>
    <div v-else-if="error" role="alert" class="space-y-3">
      <p class="text-error">{{ error }}</p>
      <UButton label="Retry" @click="load" />
    </div>
    <p v-else-if="!store.notifications.length" class="text-muted">No notifications.</p>
    <ul v-else class="divide-y divide-default">
      <li v-for="item in store.notifications" :key="item.id" class="flex items-start justify-between gap-3 py-4">
        <div class="min-w-0 wrap-anywhere">
          <h2 class="font-semibold">{{ item.title }}</h2>
          <p>{{ item.body }}</p>
          <time :datetime="item.sentAt" class="text-sm text-muted">{{ new Date(item.sentAt).toLocaleString() }}</time>
        </div>
        <UButton label="Dismiss" :loading="busy.has(item.id)" @click="dismiss(item.id)" />
      </li>
    </ul>
  </UContainer>
</template>

<script setup lang="ts">
const store = useUserNotificationsStore();
const toast = useToast();
const loading = ref(false);
const error = ref("");
const busy = reactive(new Set<string>());

async function load() {
  loading.value = true;
  error.value = "";
  try {
    await store.load();
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : "Could not load notifications.";
  } finally {
    loading.value = false;
  }
}

async function dismiss(id: string) {
  if (busy.has(id)) return;
  busy.add(id);
  try {
    await store.delete(id);
  } catch (cause) {
    toast.add({ title: "Could not dismiss notification", color: "error",
      description: cause instanceof Error ? cause.message : undefined });
  } finally {
    busy.delete(id);
  }
}

void load();
</script>
