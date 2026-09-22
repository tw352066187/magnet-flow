<template>
  <div
    class="episode_flow_card"
    :class="{ is_open: open }"
    :data-episode="episode.episode"
  >
    <div class="ep_card_header" @click="$emit('toggle')">
      <div class="ep_still_box">
        <div class="ep_still_fallback">
          <div class="ep_fallback_stamp">
            <icon-video-camera class="ep_fallback_icon" />
            <span class="ep_fallback_label">EPISODE</span>
          </div>
        </div>
        <img
          v-if="episode.stillUrl"
          :src="episode.stillUrl"
          :alt="episodeName"
          loading="lazy"
          referrerpolicy="no-referrer"
          class="ep_still_img"
          @error="onImageError"
        />
        <div class="ep_still_badge">
          E{{ String(episode.episode).padStart(2, "0") }}
        </div>
      </div>

      <div class="ep_info_box">
        <div class="ep_title_row">
          <h4 class="ep_title">
            <span class="ep_num_text">第 {{ episode.episode }} 集</span>
            <span
              v-if="episode.name && episode.name !== `第 ${episode.episode} 集`"
              class="ep_name_text"
            >
              · {{ episode.name }}
            </span>
          </h4>
        </div>

        <div class="ep_meta_row">
          <span v-if="airDate">{{ airDate }}</span>
          <span v-if="airDate && episode.runtime" class="meta_dot">·</span>
          <span v-if="episode.runtime">{{ episode.runtime }} 分钟</span>
          <span v-if="episode.voteAverage" class="meta_dot">·</span>
          <span v-if="episode.voteAverage" class="ep_rating"
            >★ {{ Number(episode.voteAverage).toFixed(1) }}</span
          >
          <template v-if="torrentCount">
            <span class="meta_dot">·</span>
            <span class="ep_torrent_count">{{ torrentCount }} 条源</span>
          </template>
        </div>

        <p v-if="episode.overview" class="ep_overview_snippet">
          {{ episode.overview }}
        </p>
      </div>

      <div class="ep_action_box">
        <button type="button" class="ep_toggle_btn">
          <span v-if="open && loading">调度中…</span>
          <span v-else-if="open">收起</span>
          <span v-else>查看磁力</span>
          <icon-loading v-if="open && loading" spin />
          <icon-down v-else :class="['toggle_chevron', { is_open: open }]" />
        </button>
      </div>
    </div>

    <div v-if="open" class="ep_torrents_panel">
      <div v-if="loading" class="panel_loading">
        <icon-sync spin /> 正在调度第 {{ episode.episode }} 集的最佳磁力源…
      </div>
      <Transition
        v-else
        :css="false"
        mode="out-in"
        @leave="onSourceLeave"
        @enter="onSourceEnter"
      >
        <TorrentQualityGroups
          v-if="torrents.length"
          key="groups"
          :groups="qualityGroups"
          hide-episode
        />
        <div
          v-else-if="emptyKind === 'zh-sub'"
          key="empty-zh-sub"
          class="panel_empty"
        >
          当前筛选下没有中文字幕资源，把字幕切回「全部」可查看更多。
        </div>
        <div
          v-else-if="emptyKind === 'verified'"
          key="empty-verified"
          class="panel_empty"
        >
          当前没有 TrueSpec 核验过的资源，关闭「仅 TrueSpec」可查看全部。
        </div>
        <div
          v-else-if="emptyKind === 'zh-audio'"
          key="empty-zh-audio"
          class="panel_empty"
        >
          当前没有中文音轨资源，切回「全部」音轨可查看更多。
        </div>
        <div
          v-else-if="emptyKind === 'filtered'"
          key="empty-filtered"
          class="panel_empty"
        >
          当前筛选下没有匹配资源，试试关掉 TrueSpec、中文音轨或中字筛选。
        </div>
        <div
          v-else-if="emptyKind === 'error'"
          key="empty-error"
          class="panel_empty panel_empty_error"
        >
          <span>本集检索失败，请重试，不要当成没有资源。</span>
          <button
            type="button"
            class="panel_retry_btn"
            @click.stop="$emit('retry')"
          >
            重试本集
          </button>
        </div>
        <div v-else key="empty-none" class="panel_empty">
          本集暂未检索到可用磁力链接，建议尝试其它集或检索整季合集包。
        </div>
      </Transition>
    </div>
  </div>
</template>

<script setup>
import { computed } from "vue";
import TorrentQualityGroups from "./TorrentQualityGroups.vue";
import { groupTorrentsByQuality } from "../helpers/torrentFilters";
import { sourceListEnter, sourceListLeave } from "@renderer/utils/motion";

const props = defineProps({
  episode: {
    type: Object,
    required: true,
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
  emptyKind: {
    type: String,
    default: "",
  },
  torrentCount: {
    type: Number,
    default: null,
  },
});

defineEmits(["toggle", "retry"]);

const episodeName = computed(() =>
  String(props.episode.name || `第 ${props.episode.episode} 集`).trim(),
);

const airDate = computed(() => {
  const value = props.episode.airDate;
  if (!value) {
    return "";
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return String(value);
  }
  return `${date.getFullYear()}年${date.getMonth() + 1}月${date.getDate()}日`;
});

const qualityGroups = computed(() => groupTorrentsByQuality(props.torrents));

function onSourceLeave(el, done) {
  if (el?.classList.contains("quality_groups")) {
    sourceListLeave(el, done);
    return;
  }
  done();
}

function onSourceEnter(el, done) {
  sourceListEnter(el, done);
}

function onImageError(e) {
  e.target.style.display = "none";
}
</script>

<style scoped>
.episode_flow_card {
  border: var(--border-ink-thick);
  border-radius: var(--radius-md);
  background: #ffffff;
  overflow: hidden;
  box-shadow: var(--shadow-comic-xs);
  transition:
    border-color var(--transition-fast),
    box-shadow 180ms ease;
}

.episode_flow_card:hover {
  box-shadow: var(--shadow-comic-sm);
}

.episode_flow_card.is_open {
  overflow: visible;
  box-shadow: var(--shadow-comic-sm);
  border-color: var(--ink-black);
}

.ep_card_header {
  display: flex;
  align-items: center;
  gap: 16px;
  padding: 12px 16px;
  cursor: pointer;
  user-select: none;
  background: #ffffff;
  transition: background var(--transition-fast);
}

.ep_card_header:hover {
  background: var(--paper-card-hover);
}

.ep_still_box {
  position: relative;
  width: 150px;
  aspect-ratio: 16 / 9;
  border-radius: var(--radius-xs);
  overflow: hidden;
  background-color: var(--paper-warm);
  background-image: radial-gradient(var(--ink-faint) 1.2px, transparent 1.2px);
  background-size: 10px 10px;
  border: var(--border-ink-thin);
  flex-shrink: 0;
}

.ep_still_img {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
  z-index: 1;
}

.ep_still_fallback {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  background-color: var(--paper-warm);
  background-image: radial-gradient(var(--ink-faint) 1.2px, transparent 1.2px);
  background-size: 10px 10px;
  color: var(--ink-medium);
  z-index: 0;
}

.ep_fallback_stamp {
  display: flex;
  align-items: center;
  gap: 5px;
}

.ep_fallback_icon {
  font-size: 18px;
  opacity: 0.65;
  color: var(--ink-dark);
}

.ep_fallback_label {
  font-size: 11px;
  font-weight: 800;
  color: var(--ink-dim);
  letter-spacing: 0.08em;
}

.ep_still_badge {
  position: absolute;
  bottom: 4px;
  left: 4px;
  background: rgba(37, 40, 48, 0.88);
  color: #ffffff;
  font-size: 11px;
  font-weight: 900;
  padding: 1px 6px;
  border-radius: 3px;
  letter-spacing: 0.05em;
  z-index: 2;
}

.ep_info_box {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.ep_title_row {
  margin: 0;
}

.ep_title {
  margin: 0;
  font-size: 15px;
  font-weight: 900;
  color: var(--ink-black);
  display: flex;
  align-items: center;
  gap: 6px;
}

.ep_num_text {
  color: var(--ink-black);
}

.ep_name_text {
  color: var(--ink-dark);
  font-weight: 800;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.ep_meta_row {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  font-weight: 700;
  color: var(--ink-dim);
}

.meta_dot {
  color: var(--line-light);
}

.ep_rating {
  color: #d97706;
}

.ep_torrent_count {
  font-size: 12px;
  font-weight: 700;
  color: #4a6fa5;
}

.ep_overview_snippet {
  margin: 2px 0 0;
  font-size: 12px;
  line-height: 1.5;
  color: var(--ink-medium);
  display: -webkit-box;
  -webkit-line-clamp: 2;
  line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.ep_action_box {
  flex-shrink: 0;
}

.ep_toggle_btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 6px 14px;
  border-radius: var(--radius-sm);
  border: var(--border-ink-thick);
  background: var(--paper-warm);
  color: var(--ink-black);
  font-size: 13px;
  font-weight: 900;
  cursor: pointer;
  box-shadow: var(--shadow-comic-xs);
  transition:
    background var(--transition-fast),
    border-color var(--transition-fast),
    box-shadow 180ms ease;
}

.ep_toggle_btn:hover {
  background: #ffffff;
  box-shadow: var(--shadow-comic-sm);
}

.toggle_chevron {
  font-size: 12px;
  transition: transform var(--transition-normal);
}

.toggle_chevron.is_open {
  transform: rotate(180deg);
}

.ep_torrents_panel {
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

.panel_empty_error {
  flex-direction: column;
  gap: 12px;
}

.panel_retry_btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 6px 14px;
  border: var(--border-ink-thick);
  border-radius: var(--radius-sm);
  background: #ffffff;
  color: var(--ink-black);
  font-size: 13px;
  font-weight: 800;
  cursor: pointer;
  box-shadow: var(--shadow-comic-xs);
  transition:
    background var(--transition-fast),
    box-shadow 180ms ease;
}

.panel_retry_btn:hover {
  background: var(--paper-card-hover);
  box-shadow: var(--shadow-comic-sm);
}
</style>
