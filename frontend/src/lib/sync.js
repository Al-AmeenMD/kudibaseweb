import api from "./api.js";
import { getQueue, removeQueue, removeLocalSale } from "./offlineDb.js";

const SYNC_STATUS_KEY = "kudibase_last_sync";

export function getLastSync() {
  return localStorage.getItem(SYNC_STATUS_KEY);
}

export function setLastSync(value) {
  localStorage.setItem(SYNC_STATUS_KEY, value);
}

export async function processSyncQueue() {
  const queue = await getQueue();
  for (const item of queue) {
    try {
      const response = await api.request({
        method: item.method,
        url: item.url,
        data: item.body
      });
      if (item.tempId && item.type === "sale") {
        await removeLocalSale(item.tempId);
      }
      await removeQueue(item.id);
      setLastSync(new Date().toISOString());
    } catch (error) {
      // stop processing if a request fails
      break;
    }
  }
}
