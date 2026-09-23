<template>
  <button
    type="button"
    class="favorite_star_btn"
    :class="{ is_active: active }"
    :title="active ? '取消收藏' : '加入收藏'"
    :aria-pressed="active"
    :aria-label="active ? '取消收藏' : '加入收藏'"
    @click.stop="onClick"
    @keydown.enter.stop
    @keydown.space.stop.prevent="onClick"
  >
    <icon-star-fill v-if="active" class="favorite_star_icon" />
    <icon-star v-else class="favorite_star_icon" />
  </button>
</template>

<script setup>
import { computed } from "vue";
import { Message } from "@arco-design/web-vue";
import { useFavoriteStore } from "@renderer/stores/favorite";

const props = defineProps({
  item: {
    type: Object,
    required: true,
  },
});

const favoriteStore = useFavoriteStore();
const active = computed(() => favoriteStore.isFavorite(props.item));

async function onClick() {
  const wasActive = active.value;
  try {
    const nowActive = await favoriteStore.toggle(props.item);
    Message.success(nowActive ? "已加入收藏" : "已取消收藏");
  } catch (error) {
    Message.error(
      error?.message || (wasActive ? "取消收藏失败" : "加入收藏失败"),
    );
  }
}
</script>

<style scoped>
.favorite_star_btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 20px;
  height: 20px;
  padding: 0;
  border: 1px solid transparent;
  border-radius: var(--radius-sm);
  background: transparent;
  color: var(--ink-medium);
  cursor: pointer;
  flex-shrink: 0;
  transition:
    border-color var(--transition-fast),
    background 180ms ease,
    color var(--transition-fast);
}

.favorite_star_btn:hover,
.favorite_star_btn:focus-visible {
  border-color: var(--ink-black);
  background: #ffffff;
  color: var(--ink-black);
}

.favorite_star_btn.is_active {
  color: #b45309;
  border-color: #b45309;
  background: #fef3c7;
}

.favorite_star_btn.is_active:hover,
.favorite_star_btn.is_active:focus-visible {
  border-color: var(--ink-black);
  color: #b45309;
  background: #fef3c7;
}

.favorite_star_icon {
  font-size: 13px;
}
</style>
