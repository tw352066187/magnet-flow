<template>
  <div class="quality_groups">
    <section
      v-for="group in groups"
      :key="group.key"
      class="quality_group"
      :class="{ is_open: expandedKey === group.key }"
    >
      <button
        type="button"
        class="quality_group_head"
        @click="toggleGroup(group.key)"
      >
        <span class="group_title">{{ group.label }}</span>
        <span class="group_meta">
          {{ group.count }} 条 · ↑ {{ group.seeders }}
          <template v-if="group.sizeHint">
            · {{ formatBytes(group.sizeHint) }}
          </template>
        </span>
        <icon-down class="group_chevron" :class="{ is_open: expandedKey === group.key }" />
      </button>
      <ul v-if="expandedKey === group.key" class="torrents_flow_list">
        <TorrentSourceCard
          v-for="(torrent, idx) in group.items"
          :key="torrent.infoHash || `${group.key}-${idx}`"
          :torrent="torrent"
          :hide-episode="hideEpisode"
        />
      </ul>
    </section>
  </div>
</template>

<script setup>
import { watch } from "vue";
import { formatBytes } from "@renderer/utils/format";
import TorrentSourceCard from "./TorrentSourceCard.vue";

const expandedKey = defineModel("expandedKey", {
  type: String,
  default: "",
});

const props = defineProps({
  groups: {
    type: Array,
    default: () => [],
  },
  hideEpisode: {
    type: Boolean,
    default: false,
  },
});

watch(
  () => props.groups.map((group) => group.key).join("|"),
  (signature) => {
    if (!signature) {
      expandedKey.value = "";
      return;
    }
    const stillOpen = props.groups.some((group) => group.key === expandedKey.value);
    if (!stillOpen) {
      expandedKey.value = props.groups[0]?.key || "";
    }
  },
  { immediate: true },
);

function toggleGroup(key) {
  expandedKey.value = expandedKey.value === key ? "" : key;
}
</script>

<style scoped>
.quality_groups {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.quality_group {
  border: var(--border-ink);
  border-radius: var(--radius-md);
  background: #ffffff;
  box-shadow: var(--shadow-comic-sm);
  overflow: hidden;
}

.quality_group.is_open {
  border-color: var(--ink-black);
}

.quality_group_head {
  width: 100%;
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 14px;
  border: none;
  background: var(--paper-warm);
  color: var(--ink-black);
  cursor: pointer;
  text-align: left;
}

.quality_group_head:hover {
  background: #ffffff;
}

.group_title {
  font-size: 13px;
  font-weight: 900;
}

.group_meta {
  flex: 1;
  font-size: 12px;
  font-weight: 700;
  color: var(--ink-medium);
}

.group_chevron {
  font-size: 12px;
  color: var(--ink-medium);
  transition: transform 180ms ease;
}

.group_chevron.is_open {
  transform: rotate(180deg);
}

.torrents_flow_list {
  list-style: none;
  margin: 0;
  padding: 10px 12px 12px;
  display: flex;
  flex-direction: column;
  gap: 10px;
  background: #ffffff;
  border-top: 1.5px dashed var(--line-light);
}
</style>
