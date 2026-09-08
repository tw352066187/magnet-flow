<template>
  <div class="search_grid_wrap">
    <div v-if="loading && !items.length" class="search_grid_status">
      正在加载资源…
    </div>

    <div v-else-if="!items.length" class="search_grid_status">
      {{ emptyText }}
    </div>

    <div v-else class="search_grid">
      <button
        v-for="item in items"
        :key="cardKey(item)"
        type="button"
        class="search_card"
        @click="$emit('select', item)"
      >
        <div class="search_card_poster">
          <img
            v-if="item.posterUrl"
            :src="item.posterUrl"
            :alt="item.title"
            referrerpolicy="no-referrer"
            loading="lazy"
          />
          <div v-else class="search_card_fallback">
            {{ posterLetter(item.title) }}
          </div>
          <span class="search_card_type">
            {{ item.contentType === "show" ? "剧集" : "电影" }}
          </span>
        </div>
        <div class="search_card_meta">
          <div class="search_card_title" :title="item.title">{{ item.title }}</div>
          <div class="search_card_sub">
            <span>{{ item.year || "—" }}</span>
            <span v-if="item.rating" class="search_card_rating">
              {{ item.rating }}
            </span>
          </div>
        </div>
      </button>
    </div>
  </div>
</template>

<script setup>
defineProps({
  items: {
    type: Array,
    default: () => [],
  },
  loading: {
    type: Boolean,
    default: false,
  },
  emptyText: {
    type: String,
    default: "没有找到可播放的资源",
  },
});

defineEmits(["select"]);

function cardKey(item) {
  return `${item.contentType || "movie"}-${item.id || item.title}`;
}

function posterLetter(title = "") {
  const text = String(title).trim();
  return text ? text.slice(0, 1).toUpperCase() : "?";
}
</script>
