<template>
  <li
    class="torrent_card"
    :class="{ is_top_score: (torrent.qualityScore || 0) >= 80 }"
  >
    <div class="torrent_header_row">
      <div class="torrent_primary_badges">
        <span
          v-if="!hideEpisode && episodeLabel(torrent)"
          class="spec_badge episode_badge"
        >
          {{ episodeLabel(torrent) }}
        </span>
        <span
          v-if="torrent.quality"
          class="spec_badge quality_badge"
          :class="qualityClass(torrent.quality)"
        >
          {{ torrent.quality }}
        </span>
        <span v-if="torrent.sourceType" class="spec_badge source_badge">
          {{ formatSource(torrent.sourceType) }}
        </span>
        <span v-if="torrent.codec" class="spec_badge codec_badge">
          {{ torrent.codec }}
        </span>
        <span
          v-if="torrent.verified"
          class="spec_badge verified_badge"
          title="TrueSpec 已扫描真实文件"
        >
          TrueSpec
        </span>
        <span
          v-if="torrent.qualityScore != null"
          class="spec_badge score_badge"
          :class="{ high_score: torrent.qualityScore >= 80 }"
        >
          ★ {{ torrent.qualityScore }}分
        </span>
      </div>

      <div class="torrent_metrics">
        <span class="torrent_size_text">
          {{ formatSize(torrent.sizeBytes) }}
        </span>
        <span
          class="torrent_seeders_badge"
          :class="{
            fast_seeders: (torrent.seeders || 0) >= 30,
            medium_seeders:
              (torrent.seeders || 0) >= 5 && (torrent.seeders || 0) < 30,
          }"
        >
          ↑ {{ torrent.seeders ?? 0 }} 做种
        </span>
      </div>
    </div>

    <div class="torrent_raw_title" :title="torrent.rawTitle">
      {{ torrent.rawTitle }}
    </div>

    <div class="torrent_secondary_tags">
      <span
        v-if="hasChineseTorrent(torrent)"
        class="feature_badge chinese_badge"
      >
        🇨🇳 中文字幕/音轨
      </span>
      <span
        v-if="audioCount > 0"
        class="feature_badge track_count_badge"
        :title="audioLangTitle"
      >
        音轨 {{ audioCount }}
      </span>
      <span
        v-if="subtitleCount != null"
        class="feature_badge track_count_badge"
        :title="subtitleLangTitle"
      >
        字幕 {{ subtitleCount }}
      </span>
      <span v-if="torrent.hdrType" class="feature_badge hdr_badge">
        {{ torrent.hdrType }}
      </span>
      <span v-if="torrent.audioCodec" class="feature_badge">
        {{ torrent.audioCodec }}
      </span>
      <span v-if="torrent.releaseGroup" class="feature_badge group_badge">
        GRP: {{ torrent.releaseGroup }}
      </span>
      <span v-if="torrent.source" class="feature_badge site_badge">
        源: {{ cleanSource(torrent.source) }}
      </span>
    </div>

    <div class="torrent_card_actions">
      <button
        type="button"
        class="copy_magnet_btn"
        title="复制磁力链接到剪贴板"
        @click="onCopyMagnet(torrent)"
      >
        <icon-copy />
        <span>复制磁力</span>
      </button>

      <div class="action_buttons_right">
        <a-button
          size="small"
          class="download_action_btn"
          :loading="actingMode === 'add'"
          :disabled="Boolean(actingMode)"
          @click="onUseTorrent(false)"
        >
          <template #icon><icon-download /></template>
          加入下载
        </a-button>
        <a-button
          type="primary"
          size="small"
          class="play_action_btn"
          :loading="actingMode === 'play'"
          :disabled="Boolean(actingMode)"
          @click="onUseTorrent(true)"
        >
          <template #icon><icon-play-arrow /></template>
          立即播放
        </a-button>
      </div>
    </div>
  </li>
</template>

<script setup>
import { computed, ref } from "vue";
import { Message } from "@arco-design/web-vue";
import { formatBytes } from "@renderer/utils/format";
import { hasChineseTorrent } from "../helpers/torrentChinese";
import { formatLangCode } from "@renderer/utils/subtitle";
import { usePlayMagnet } from "@renderer/composables/usePlayMagnet";
import { useSettingStore } from "@renderer/stores/setting";

const props = defineProps({
  torrent: {
    type: Object,
    required: true,
  },
  hideEpisode: {
    type: Boolean,
    default: false,
  },
});

const { addMagnet } = usePlayMagnet();
const settingStore = useSettingStore();
const actingMode = ref("");
const needsApiKey = computed(
  () => !String(settingStore.settings.torrentClawApiKey || "").trim(),
);

function uniqueLangLabels(codes = []) {
  const seen = new Set();
  const labels = [];
  for (const code of codes) {
    const key = String(code || "")
      .trim()
      .toLowerCase();
    if (!key || seen.has(key)) {
      continue;
    }
    seen.add(key);
    labels.push(formatLangCode(key) || key.toUpperCase());
  }
  return labels;
}

const audioCount = computed(() => {
  const spec = props.torrent.trueSpec?.audioTracks;
  if (Array.isArray(spec) && spec.length) {
    return spec.length;
  }
  const langs = props.torrent.languages;
  return Array.isArray(langs) ? langs.length : 0;
});

const subtitleCount = computed(() => {
  const spec = props.torrent.trueSpec?.subtitleTracks;
  if (Array.isArray(spec)) {
    return spec.length;
  }
  const langs = props.torrent.subtitleLanguages;
  if (Array.isArray(langs)) {
    return langs.length;
  }
  return null;
});

const audioLangTitle = computed(() => {
  const spec = props.torrent.trueSpec?.audioTracks;
  const codes =
    Array.isArray(spec) && spec.length
      ? spec.map((item) => item.lang)
      : props.torrent.languages;
  const labels = uniqueLangLabels(codes);
  return labels.length ? `音轨：${labels.join(" / ")}` : "";
});

const subtitleLangTitle = computed(() => {
  const spec = props.torrent.trueSpec?.subtitleTracks;
  const codes = Array.isArray(spec)
    ? spec.map((item) => item.lang)
    : props.torrent.subtitleLanguages;
  const labels = uniqueLangLabels(codes);
  if (labels.length) {
    return `字幕：${labels.join(" / ")}`;
  }
  if (subtitleCount.value === 0) {
    return "无字幕轨";
  }
  return "";
});

function formatSize(sizeBytes) {
  const n = Number(sizeBytes);
  return formatBytes(Number.isFinite(n) ? n : 0);
}

function episodeLabel(torrent) {
  if (torrent.season == null) {
    return "";
  }
  const season = String(torrent.season).padStart(2, "0");
  if (torrent.episode == null) {
    return `第 ${season} 季`;
  }
  return `S${season}E${String(torrent.episode).padStart(2, "0")}`;
}

function qualityClass(q = "") {
  const str = String(q).toLowerCase();
  if (str.includes("2160") || str.includes("4k")) {
    return "quality_4k";
  }
  if (str.includes("1080")) {
    return "quality_1080";
  }
  return "";
}

function formatSource(s = "") {
  return String(s).toUpperCase();
}

function cleanSource(src = "") {
  return String(src).replace(/^prowlarr:/i, "");
}

/** 从片源对象解析磁力：优先 magnetUrl，否则用 infoHash 拼装 */
function resolveMagnetUri(torrent) {
  const direct = String(torrent?.magnetUrl || torrent?.magnet || "").trim();
  if (direct.toLowerCase().startsWith("magnet:")) {
    return direct;
  }
  const hash = String(torrent?.infoHash || "").trim();
  if (!hash) {
    return "";
  }
  const name = String(torrent?.rawTitle || torrent?.title || "").trim();
  const dn = name ? `&dn=${encodeURIComponent(name)}` : "";
  return `magnet:?xt=urn:btih:${hash}${dn}`;
}

async function onUseTorrent(playNow) {
  const magnetUri = resolveMagnetUri(props.torrent);
  if (!magnetUri) {
    Message.error(
      needsApiKey.value
        ? "未配置 API Key，无法获取磁力链接，请到应用设置中填写"
        : "该资源没有磁力链接",
    );
    return;
  }
  actingMode.value = playNow ? "play" : "add";
  try {
    await addMagnet(magnetUri, { playNow });
  } catch (err) {
    Message.error(err.message || (playNow ? "播放失败" : "添加失败"));
  } finally {
    actingMode.value = "";
  }
}

async function onCopyMagnet(torrent) {
  const magnetUri = resolveMagnetUri(torrent);
  if (!magnetUri) {
    Message.error("未找到有效的磁力链接，请先在应用设置中配置 API Key");
    return;
  }
  try {
    await navigator.clipboard.writeText(magnetUri);
    Message.success("磁力链接已复制到剪贴板");
  } catch {
    Message.error("复制失败，请手动选择复制");
  }
}
</script>

<style scoped>
.torrent_card {
  padding: 12px 14px;
  background: #ffffff;
  border: var(--border-ink);
  border-radius: var(--radius-md);
  box-shadow: var(--shadow-comic-sm);
  display: flex;
  flex-direction: column;
  gap: 9px;
  list-style: none;
  transition:
    border-color var(--transition-fast),
    box-shadow 180ms ease;
}

.torrent_card:hover {
  border-color: var(--ink-black);
  box-shadow: var(--shadow-comic);
}

.torrent_card.is_top_score {
  outline: 2px solid var(--ink-black);
  outline-offset: -2px;
}

.torrent_header_row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
}

.torrent_primary_badges {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}

.spec_badge {
  font-size: 11px;
  font-weight: 900;
  padding: 2px 7px;
  border-radius: var(--radius-sm);
  border: 1px solid var(--ink-black);
  letter-spacing: 0.02em;
}

.episode_badge {
  background: var(--ink-black);
  color: #ffffff;
}

.quality_badge {
  background: var(--paper-warm);
  color: var(--ink-black);
}

.quality_badge.quality_4k {
  background: var(--ink-black);
  color: #ffffff;
}

.quality_badge.quality_1080 {
  background: var(--paper-elevated);
  color: var(--ink-black);
}

.source_badge {
  background: #ffffff;
  color: var(--ink-dark);
}

.codec_badge {
  background: #ffffff;
  color: var(--ink-medium);
}

.verified_badge {
  background: #ecfdf5;
  border-color: #047857;
  color: #065f46;
}

.score_badge {
  background: #ffffff;
  color: var(--ink-dark);
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
}

.score_badge.high_score {
  background: #fffbeb;
  border-color: #b45309;
  color: #92400e;
}

.torrent_metrics {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-left: auto;
}

.torrent_size_text {
  font-size: 12px;
  font-weight: 800;
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  color: var(--ink-black);
}

.torrent_seeders_badge {
  font-size: 11px;
  font-weight: 800;
  padding: 1px 6px;
  border-radius: var(--radius-sm);
  border: 1px solid var(--ink-black);
  background: var(--paper-warm);
  color: var(--ink-dark);
  white-space: nowrap;
}

.torrent_seeders_badge.fast_seeders {
  background: #ecfdf5;
  border-color: #047857;
  color: #065f46;
}

.torrent_seeders_badge.medium_seeders {
  background: #f0fdf4;
  color: #166534;
}

.torrent_raw_title {
  font-size: 12px;
  font-weight: 700;
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  color: var(--ink-dark);
  line-height: 1.45;
  word-break: break-all;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
  padding: 4px 6px;
  background: var(--paper-warm);
  border-radius: var(--radius-sm);
  border: 1px dashed var(--line-light);
}

.torrent_secondary_tags {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}

.feature_badge {
  font-size: 11px;
  font-weight: 700;
  padding: 1px 6px;
  border-radius: 999px;
  background: #ffffff;
  border: 1px solid var(--line-light);
  color: var(--ink-medium);
}

.chinese_badge {
  border-color: #dc2626;
  background: #fef2f2;
  color: #991b1b;
  font-weight: 800;
}

.track_count_badge {
  font-variant-numeric: tabular-nums;
  color: var(--ink-dark);
  border-color: var(--ink-black);
}

.hdr_badge {
  border-color: var(--ink-black);
  color: var(--ink-black);
  font-weight: 800;
}

.group_badge {
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
}

.torrent_card_actions {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-top: 2px;
  padding-top: 8px;
  border-top: 1px dashed var(--line-light);
}

.copy_magnet_btn {
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 4px 8px;
  border-radius: var(--radius-sm);
  background: transparent;
  border: 1px solid transparent;
  font-size: 12px;
  font-weight: 700;
  color: var(--ink-medium);
  cursor: pointer;
  transition:
    background var(--transition-fast),
    border-color var(--transition-fast),
    color var(--transition-fast);
}

.copy_magnet_btn:hover {
  background: var(--paper-warm);
  border-color: var(--line-light);
  color: var(--ink-black);
}

.action_buttons_right {
  display: flex;
  align-items: center;
  gap: 8px;
}

.download_action_btn {
  font-weight: 700 !important;
}

.play_action_btn {
  font-weight: 900 !important;
  letter-spacing: 0.03em;
}
</style>
