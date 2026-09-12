<template>
  <div class="season_pack_card" :class="{ is_expanded: open }">
    <div class="pack_header_row" @click="$emit('toggle')">
      <div class="pack_title_left">
        <span class="pack_icon_wrap">
          <icon-folder />
        </span>
        <span class="pack_title_text">
          整季合集资源 (第
          {{ selectedSeason === 0 ? "特别篇" : selectedSeason }} 季)
        </span>
        <span v-if="torrents.length" class="pack_badge">
          {{ torrents.length }} 条整季包
        </span>
        <span
          v-else-if="chineseFilterOn && !torrents.length && !loading"
          class="pack_badge pack_badge_filter_empty"
        >
          无中字整季包
        </span>
        <span v-else-if="loading" class="pack_loading_tag">
          <icon-sync spin /> 正在检索整季包…
        </span>
      </div>
      <button type="button" class="pack_toggle_btn">
        <span>{{ open ? "收起合集包" : "查看整季合集" }}</span>
        <icon-down :class="['toggle_chevron', { is_open: open }]" />
      </button>
    </div>

    <div v-if="open" class="pack_body_panel">
      <div v-if="loading" class="panel_loading">
        <icon-sync spin /> 正在调度整季合集种子…
      </div>
      <div v-else-if="!torrents.length && chineseFilterOn" class="panel_empty">
        当前筛选下没有中文字幕整季包，再点一次海报印章可查看全部。
      </div>
      <div v-else-if="!torrents.length" class="panel_empty">
        本季暂未检索到整季合集包，请在下方按集挑选单集资源。
      </div>
      <ul v-else class="torrents_flow_list">
        <TorrentSourceCard
          v-for="(torrent, idx) in torrents"
          :key="torrent.infoHash || `pack-${idx}`"
          :torrent="torrent"
          hide-episode
        />
      </ul>
    </div>
  </div>
</template>

<script setup>
import TorrentSourceCard from "./TorrentSourceCard.vue";

defineProps({
  selectedSeason: {
    type: [Number, String],
    default: null,
  },
  open: {
    type: Boolean,
    default: false,
  },
  loading: {
    type: Boolean,
    default: false,
  },
  torrents: {
    type: Array,
    default: () => [],
  },
  chineseFilterOn: {
    type: Boolean,
    default: false,
  },
  rawCount: {
    type: Number,
    default: 0,
  },
  apiFiltered: {
    type: Boolean,
    default: false,
  },
});

defineEmits(["toggle"]);
</script>

<style scoped>
.season_pack_card {
  border: 2px dashed var(--ink-black);
  border-radius: var(--radius-md);
  background: #ffffff;
  overflow: hidden;
  box-shadow: var(--shadow-comic-xs);
  transition: all var(--transition-fast);
}

.season_pack_card.is_expanded {
  border-style: solid;
  box-shadow: var(--shadow-comic-sm);
}

.pack_header_row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 12px 18px;
  background: var(--paper-card);
  cursor: pointer;
  user-select: none;
}

.pack_header_row:hover {
  background: var(--paper-card-hover);
}

.pack_title_left {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
}

.pack_icon_wrap {
  width: 28px;
  height: 28px;
  border-radius: var(--radius-xs);
  background: #fef3c7;
  border: 1px solid #b45309;
  color: #b45309;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 16px;
  flex-shrink: 0;
}

.pack_title_text {
  font-size: 14px;
  font-weight: 900;
  color: var(--ink-black);
}

.pack_badge {
  font-size: 11px;
  font-weight: 800;
  padding: 2px 8px;
  border-radius: 999px;
  background: #d97706;
  color: #ffffff;
}

.pack_badge_filter_empty {
  background: #fef2f2;
  color: #991b1b;
  border: 1px solid #dc2626;
}

.pack_loading_tag {
  font-size: 12px;
  color: var(--ink-dim);
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

.pack_toggle_btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 4px 12px;
  border-radius: var(--radius-xs);
  border: var(--border-ink-thin);
  background: #ffffff;
  color: var(--ink-black);
  font-size: 13px;
  font-weight: 800;
  cursor: pointer;
}

.toggle_chevron {
  font-size: 12px;
  transition: transform var(--transition-normal);
}

.toggle_chevron.is_open {
  transform: rotate(180deg);
}

.pack_body_panel {
  padding: 16px;
  background: var(--paper-warm);
  border-top: 1.5px solid var(--ink-black);
}

.torrents_flow_list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.panel_loading {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 28px 16px;
  font-size: 13px;
  font-weight: 800;
  color: var(--ink-dark);
}

.panel_empty {
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 28px 16px;
  font-size: 13px;
  font-weight: 700;
  color: var(--ink-dim);
}
</style>
