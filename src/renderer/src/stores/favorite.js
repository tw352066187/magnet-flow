import { defineStore } from "pinia";
import { ref } from "vue";
import { favoriteKey, toggleFavoriteList } from "@renderer/utils/favoriteIdentity";

export const useFavoriteStore = defineStore("favorite", () => {
  const items = ref([]);

  async function load() {
    const list = await window.magnetAPI.listFavorites();
    items.value = Array.isArray(list) ? list : [];
  }

  function isFavorite(item) {
    const key = favoriteKey(item);
    return items.value.some((row) => row.favoriteKey === key);
  }

  async function toggle(item) {
    const next = toggleFavoriteList(items.value, item);
    // 用字符串过 contextBridge，避免票根上的响应式对象无法克隆
    const saved = await window.magnetAPI.saveFavorites(JSON.stringify(next));
    items.value = Array.isArray(saved) ? saved : [];
    return isFavorite(item);
  }

  async function clear() {
    const saved = await window.magnetAPI.saveFavorites([]);
    items.value = Array.isArray(saved) ? saved : [];
  }

  return {
    items,
    load,
    isFavorite,
    toggle,
    clear,
  };
});
