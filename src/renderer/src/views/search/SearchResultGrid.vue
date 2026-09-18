<template>
  <div ref="gridRef" class="search_grid_container">
    <div v-if="loading && !items.length" class="search_grid skeleton_grid">
      <div v-for="n in 12" :key="n" class="skeleton_ticket">
        <div class="skeleton_ticket_head" />
        <div class="skeleton_poster" />
        <div class="skeleton_tear">
          <span class="skeleton_tear_line" />
        </div>
        <div class="skeleton_meta">
          <div class="skeleton_line title" />
          <div class="skeleton_line subtitle" />
          <div class="skeleton_line barcode" />
        </div>
      </div>
    </div>

    <div
      v-else-if="!items.length"
      ref="emptyRef"
      class="empty_state magnet_box"
    >
      <div class="empty_tape">NO REELS FOUND / 留白档案</div>
      <div class="empty_icon_box">
        <icon-video-camera />
      </div>
      <div class="empty_title">未能找到相关胶卷资源</div>
      <div class="empty_desc">
        {{
          emptyText ||
          "尝试更换更通用的影片译名，或在上方调整评分、年份等筛选条件。"
        }}
      </div>
      <div class="empty_actions">
        <a-button
          type="primary"
          size="medium"
          class="empty_btn"
          @click="$emit('reset')"
        >
          <template #icon><icon-refresh /></template>
          重置筛选并探索热门
        </a-button>
      </div>
    </div>

    <div v-else class="search_grid">
      <component
        :is="
          item.contentType === 'collection'
            ? CollectionTicketCard
            : SearchTicketCard
        "
        v-for="item in items"
        :key="cardKey(item)"
        :item="item"
        @select="$emit('select', $event)"
      />
    </div>
  </div>
</template>

<script setup>
import { nextTick, onUnmounted, ref, watch } from "vue";
import CollectionTicketCard from "./components/CollectionTicketCard.vue";
import SearchTicketCard from "./components/SearchTicketCard.vue";
import { emptyStateIn, gsap, punchTicketGrid } from "@renderer/utils/motion";

const props = defineProps({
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
    default: "",
  },
});

defineEmits(["select", "reset"]);

const gridRef = ref(null);
const emptyRef = ref(null);
const seenKeys = new Set();
let gsapContext = null;

onUnmounted(() => {
  gsapContext?.revert();
  gsapContext = null;
});

const ctx = {
  add(fn) {
    if (!gsapContext) {
      gsapContext = gsap.context(() => {});
    }
    return gsapContext.add(fn);
  },
  revert() {
    gsapContext?.revert();
    gsapContext = null;
  },
};

function cardKey(item) {
  return `${item.contentType || "movie"}-${item.id || item.contentId || item.tmdbId || item.title || item.name}`;
}

watch(
  () => [props.loading, props.items.map(cardKey).join("|")],
  async ([loading]) => {
    await nextTick();
    if (loading && !props.items.length) {
      seenKeys.clear();
      ctx.revert();
      return;
    }
    if (!props.items.length) {
      seenKeys.clear();
      ctx.revert();
      emptyStateIn(emptyRef.value);
      return;
    }
    const cards = [...(gridRef.value?.querySelectorAll(".ticket_card") || [])];
    cards.forEach((el, index) => {
      el.dataset.motionKey = cardKey(props.items[index] || {});
    });
    const scroller = gridRef.value?.closest(".page_body");
    punchTicketGrid(
      cards,
      seenKeys,
      (el) => el.dataset.motionKey,
      scroller,
      ctx,
    );
  },
  { flush: "post", immediate: true },
);
</script>

<style scoped>
.search_grid_container {
  width: 100%;
}

.search_grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(160px, 1fr));
  gap: 18px 16px;
}

.skeleton_grid {
  pointer-events: none;
}

.skeleton_ticket {
  display: flex;
  flex-direction: column;
  background: #fdfcf9;
  border: var(--border-ink);
  border-radius: var(--radius-md);
  box-shadow: var(--shadow-comic-sm);
  overflow: hidden;
}

.skeleton_ticket_head {
  height: 22px;
  background: var(--paper-warm);
  animation: pulse-paper 1.4s ease-in-out infinite;
}

.skeleton_poster {
  width: 100%;
  aspect-ratio: 2 / 2.85;
  background: var(--paper-elevated);
  animation: pulse-paper 1.4s ease-in-out infinite;
}

.skeleton_tear {
  position: relative;
  height: 16px;
  background: #fdfcf9;
  display: flex;
  align-items: center;
  padding: 0 10px;
}

.skeleton_tear_line {
  flex: 1;
  border-top: 2px dashed var(--ink-faint);
}

.skeleton_meta {
  padding: 8px 10px 10px;
  display: flex;
  flex-direction: column;
  gap: 7px;
}

.skeleton_line {
  height: 11px;
  border-radius: 3px;
  background: var(--paper-warm);
  animation: pulse-paper 1.4s ease-in-out infinite;
}

.skeleton_line.title {
  width: 85%;
  height: 13px;
}

.skeleton_line.subtitle {
  width: 50%;
}

.skeleton_line.barcode {
  width: 40%;
  height: 10px;
  margin-top: 2px;
}

@keyframes pulse-paper {
  0%,
  100% {
    opacity: 0.6;
  }
  50% {
    opacity: 1;
  }
}
</style>
