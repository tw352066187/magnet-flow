<template>
  <div ref="groupsRef" class="quality_groups">
    <section
      v-for="group in groups"
      :key="group.key"
      class="quality_fieldset"
      :class="toneClass(group.key)"
      :data-flip-id="`g-${group.key}`"
    >
      <span class="quality_legend">
        {{ group.label }}
        <span class="quality_legend_meta">
          · {{ group.count }} 条 · ↑ {{ group.seeders }}
        </span>
      </span>
      <ul class="torrents_flow_list">
        <TorrentSourceCard
          v-for="(torrent, idx) in group.items"
          :key="torrent.infoHash || `${group.key}-${idx}`"
          :data-hash="torrent.infoHash || `${group.key}-${idx}`"
          :data-flip-id="torrent.infoHash || `${group.key}-${idx}`"
          :torrent="torrent"
          :hide-episode="hideEpisode"
        />
      </ul>
    </section>
  </div>
</template>

<script setup>
import { nextTick, onBeforeUnmount, ref, watch } from "vue";
import TorrentSourceCard from "./TorrentSourceCard.vue";
import {
  captureFlipState,
  playSourceListFlip,
  settleSourceListMotion,
} from "@renderer/utils/motion";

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

const groupsRef = ref(null);
let flipTl = null;
let lastSignature = "";
let motionGen = 0;

function motionEls() {
  return groupsRef.value?.querySelectorAll(".quality_fieldset, .torrent_card");
}

function groupsSignature(groups = []) {
  return groups
    .map(
      (group) =>
        `${group.key}:${group.items
          .map((torrent) => torrent.infoHash || "")
          .join(",")}`,
    )
    .join("|");
}

watch(
  () => props.groups,
  async (next, prev) => {
    const gen = ++motionGen;
    const signature = groupsSignature(next);
    // 先卸掉上一段半程样式再拍照，避免 Flip 把 rotateX / absolute 记成原始样式
    settleSourceListMotion(flipTl, motionEls());
    flipTl = null;
    const state = prev ? captureFlipState(motionEls()) : null;
    await nextTick();
    if (gen !== motionGen) {
      return;
    }
    if (prev && signature === lastSignature) {
      return;
    }
    lastSignature = signature;
    flipTl = playSourceListFlip(state, motionEls());
  },
  { flush: "pre", immediate: true },
);

onBeforeUnmount(() => {
  motionGen += 1;
  settleSourceListMotion(flipTl, motionEls());
  flipTl = null;
});

/** 各画质档虚线色：淡红 / 淡蓝 / 淡绿 / 淡褐，贴近档案风低饱和 */
const TONE_CLASS = {
  "2160p": "quality_tone_uhd",
  "1080p": "quality_tone_fhd",
  "720p": "quality_tone_hd",
  other: "quality_tone_other",
};

function toneClass(key) {
  return TONE_CLASS[key] || TONE_CLASS.other;
}
</script>

<style scoped>
.quality_groups {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.quality_fieldset {
  position: relative;
  margin: 0;
  padding: 16px 14px 14px;
  border: 2px dashed var(--quality-border, var(--line-light));
  border-radius: var(--radius-md);
  background: #ffffff;
}

/* 4K：淡红 */
.quality_tone_uhd {
  --quality-border: #d4a3a3;
  --quality-legend: #8b4545;
}

/* 1080P：淡蓝 */
.quality_tone_fhd {
  --quality-border: #9eb8d4;
  --quality-legend: #3d5f82;
}

/* 720P：淡绿 */
.quality_tone_hd {
  --quality-border: #9ec4b0;
  --quality-legend: #3d6b55;
}

/* 其他：淡褐 */
.quality_tone_other {
  --quality-border: #c4b08a;
  --quality-legend: #6b5638;
}

.quality_legend {
  position: absolute;
  left: 20px;
  top: 0;
  transform: translateY(-50%);
  display: inline-flex;
  align-items: baseline;
  gap: 4px;
  max-width: calc(100% - 40px);
  padding: 2px 8px;
  background: #ede9df;
  border: 2px dashed var(--quality-border, var(--line-light));
  border-radius: var(--radius-sm);
  font-size: 15px;
  font-weight: 900;
  color: var(--quality-legend, var(--ink-black));
  line-height: 1.2;
}

.quality_legend_meta {
  font-size: 13px;
  font-weight: 700;
  color: var(--ink-medium);
}

.torrents_flow_list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 10px;
}
</style>
