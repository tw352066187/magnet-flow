import { defineStore } from "pinia";
import { ref } from "vue";

export const useSearchStore = defineStore("search", () => {
  const query = ref("");
  const type = ref("");
  const quality = ref("");
  const mode = ref("popular");
  const results = ref([]);
  const popular = ref([]);
  const page = ref(1);
  const total = ref(0);
  const error = ref("");
  const activeSearchQ = ref("");
  const scrollTop = ref(0);

  function hasCachedList() {
    if (mode.value === "search") {
      return results.value.length > 0;
    }
    return popular.value.length > 0;
  }

  return {
    query,
    type,
    quality,
    mode,
    results,
    popular,
    page,
    total,
    error,
    activeSearchQ,
    scrollTop,
    hasCachedList,
  };
});
