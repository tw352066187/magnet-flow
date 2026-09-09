<template>
  <a-drawer
    :visible="visible"
    :width="540"
    unmount-on-close
    :footer="false"
    class="vintage_torrent_drawer"
    @update:visible="$emit('update:visible', $event)"
  >
    <!-- 自定义抽屉头部 -->
    <template #title>
      <div class="drawer_custom_header">
        <icon-film class="drawer_header_icon" />
        <span class="drawer_header_title">磁力片源档案卷宗</span>
        <span class="drawer_header_tape">ARCHIVE DISPATCH</span>
      </div>
    </template>

    <div v-if="item" class="drawer_content_body">
      <!-- 影片摘要档案卡片 (Film Archive Banner) -->
      <div class="film_banner_card">
        <div class="banner_poster_box">
          <img
            v-if="item.posterUrl"
            :src="item.posterUrl"
            :alt="item.title"
            class="banner_poster_img"
            referrerpolicy="no-referrer"
          />
          <div v-else class="banner_poster_fallback">
            <icon-film />
          </div>
        </div>

        <div class="banner_info_box">
          <div class="banner_title_row">
            <h2 class="banner_title" :title="item.title">{{ item.title }}</h2>
          </div>

          <div
            v-if="item.titleOriginal && item.titleOriginal !== item.title"
            class="banner_original_title"
          >
            {{ item.titleOriginal }}
          </div>

          <div class="banner_meta_badges">
            <span v-if="item.year" class="meta_badge year_badge">{{
              item.year
            }}</span>
            <span class="meta_badge type_badge">
              {{ item.contentType === "show" ? "电视连续剧" : "电影长片" }}
            </span>
            <span v-if="displayRating(item)" class="meta_badge rating_badge">
              <icon-star-fill class="star_icon" />
              <span>{{ displayRating(item) }}</span>
            </span>
            <span v-if="genreText(item)" class="meta_badge genre_badge">
              {{ genreText(item) }}
            </span>
          </div>

          <!-- 剧情简介（可折叠） -->
          <div v-if="item.overview" class="banner_overview_wrap">
            <p
              class="banner_overview_text"
              :class="{ is_clamped: !overviewExpanded }"
              @click="overviewExpanded = !overviewExpanded"
            >
              {{ item.overview }}
            </p>
            <span
              v-if="item.overview.length > 80"
              class="overview_toggle_btn"
              @click="overviewExpanded = !overviewExpanded"
            >
              {{ overviewExpanded ? "收起简介" : "展开全部" }}
            </span>
          </div>
        </div>
      </div>

      <div v-if="missingMagnets" class="sources_key_notice">
        当前片源没有磁力链接。未配置 TorrentClaw API Key
        时，服务端只会返回片名与做种信息。请到「应用设置」填写免费 Key。
      </div>

      <!-- 磁力源列表小标题栏 -->
      <div class="sources_section_header">
        <div class="sources_header_left">
          <span class="sources_section_title">可用磁力源</span>
          <span v-if="torrents.length" class="sources_count_pill">
            共 {{ torrents.length }} 条
          </span>
        </div>
        <div class="sources_header_right">
          <span class="sources_sort_tip">按质量评分智能排序</span>
        </div>
      </div>

      <!-- 加载中指示 -->
      <div v-if="loading" class="sources_loading_state">
        <div class="loading_spinner_box">
          <icon-sync spin class="loading_spin_icon" />
        </div>
        <div class="loading_text">正在从 30+ 索引站点调度可用磁力…</div>
        <div class="loading_sub">TrueSpec 校验编码格式与做种健康度</div>
      </div>

      <!-- 暂无磁力空状态 -->
      <div v-else-if="!torrents.length" class="sources_empty_box">
        <div class="empty_tape_sm">NO SEEDS / 暂无资源</div>
        <icon-cloud-download class="empty_sources_icon" />
        <div class="empty_sources_title">暂未检索到该影片的可用磁力</div>
        <div class="empty_sources_desc">
          建议稍后重试，或尝试搜索影片的原名 / 英文别名以获取更多发布组源。
        </div>
      </div>

      <!-- 磁力源列表 -->
      <ul v-else class="torrent_list">
        <li
          v-for="(torrent, idx) in torrents"
          :key="torrent.infoHash || idx"
          class="torrent_card"
          :class="{ is_top_score: (torrent.qualityScore || 0) >= 80 }"
        >
          <!-- 卡片顶层特性徽章栏 -->
          <div class="torrent_header_row">
            <div class="torrent_primary_badges">
              <!-- 剧集分集标志 -->
              <span
                v-if="episodeLabel(torrent)"
                class="spec_badge episode_badge"
              >
                {{ episodeLabel(torrent) }}
              </span>

              <!-- 清晰度胶囊 -->
              <span
                v-if="torrent.quality"
                class="spec_badge quality_badge"
                :class="qualityClass(torrent.quality)"
              >
                {{ torrent.quality }}
              </span>

              <!-- 媒介来源 -->
              <span v-if="torrent.sourceType" class="spec_badge source_badge">
                {{ formatSource(torrent.sourceType) }}
              </span>

              <!-- 编码 -->
              <span v-if="torrent.codec" class="spec_badge codec_badge">
                {{ torrent.codec }}
              </span>

              <!-- 质量评分 -->
              <span
                v-if="torrent.qualityScore != null"
                class="spec_badge score_badge"
                :class="{ high_score: torrent.qualityScore >= 80 }"
              >
                ★ {{ torrent.qualityScore }}分
              </span>
            </div>

            <!-- 体积与做种健康度 -->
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

          <!-- 原始发布标题 -->
          <div class="torrent_raw_title" :title="torrent.rawTitle">
            {{ torrent.rawTitle }}
          </div>

          <!-- 次要特性标签栏：音轨、HDR、字幕、发布组 -->
          <div class="torrent_secondary_tags">
            <!-- 中文/国配特殊高光 -->
            <span
              v-if="hasChinese(torrent)"
              class="feature_badge chinese_badge"
            >
              🇨🇳 中文字幕/音轨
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

          <!-- 卡片动作栏 -->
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
                :loading="
                  actingHash === torrent.infoHash && actingMode === 'add'
                "
                :disabled="Boolean(actingHash)"
                @click="$emit('add', torrent)"
              >
                <template #icon><icon-download /></template>
                加入下载
              </a-button>

              <a-button
                type="primary"
                size="small"
                class="play_action_btn"
                :loading="
                  actingHash === torrent.infoHash && actingMode === 'play'
                "
                :disabled="Boolean(actingHash)"
                @click="$emit('play', torrent)"
              >
                <template #icon><icon-play-arrow /></template>
                立即播放
              </a-button>
            </div>
          </div>
        </li>
      </ul>
    </div>
  </a-drawer>
</template>

<script setup>
import { computed, ref } from "vue";
import { Message } from "@arco-design/web-vue";
import { formatBytes } from "@renderer/utils/format";
import { resolveMagnetUri } from "@renderer/utils/magnet";

const props = defineProps({
  visible: {
    type: Boolean,
    default: false,
  },
  item: {
    type: Object,
    default: null,
  },
  loading: {
    type: Boolean,
    default: false,
  },
  actingHash: {
    type: String,
    default: "",
  },
  actingMode: {
    type: String,
    default: "",
  },
});

defineEmits(["update:visible", "play", "add"]);

const overviewExpanded = ref(false);

const torrents = computed(() => {
  const list = [...(props.item?.torrents || [])];
  list.sort((a, b) => {
    const scoreDiff = (b.qualityScore || 0) - (a.qualityScore || 0);
    if (scoreDiff !== 0) {
      return scoreDiff;
    }
    return (b.seeders || 0) - (a.seeders || 0);
  });
  return list;
});

const missingMagnets = computed(() => {
  if (props.loading || !torrents.value.length) {
    return false;
  }
  return torrents.value.every(
    (torrent) => !torrent.magnetUrl && !torrent.magnet && !torrent.infoHash,
  );
});

function formatSize(sizeBytes) {
  const n = Number(sizeBytes);
  return formatBytes(Number.isFinite(n) ? n : 0);
}

function displayRating(item) {
  const rate = item.rating || item.ratingTmdb || item.ratingImdb;
  if (!rate) {
    return "";
  }
  const n = Number(rate);
  return Number.isFinite(n) && n > 0 ? n.toFixed(1) : "";
}

function genreText(item) {
  if (Array.isArray(item.genres) && item.genres.length) {
    return item.genres.slice(0, 3).join(" · ");
  }
  return "";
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

function hasChinese(torrent) {
  const langs = (torrent.languages || []).map((l) => String(l).toLowerCase());
  const subs = (torrent.subtitleLanguages || []).map((s) =>
    String(s).toLowerCase(),
  );
  const isZh =
    langs.includes("zh") ||
    langs.includes("chi") ||
    langs.includes("zho") ||
    subs.includes("zh") ||
    subs.includes("chi") ||
    subs.includes("zho");
  const raw = String(torrent.rawTitle || "").toLowerCase();
  const rawZh =
    raw.includes("chinese") ||
    raw.includes("中字") ||
    raw.includes("国配") ||
    raw.includes("简繁");
  return isZh || rawZh;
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
/* 抽屉头部 */
.drawer_custom_header {
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
}

.drawer_header_icon {
  font-size: 18px;
  color: var(--ink-black);
}

.drawer_header_title {
  font-size: 15px;
  font-weight: 900;
  letter-spacing: 0.04em;
  color: var(--ink-black);
}

.drawer_header_tape {
  margin-left: auto;
  font-size: 10px;
  font-weight: 800;
  letter-spacing: 0.08em;
  padding: 2px 7px;
  border-radius: 4px;
  background: var(--paper-warm);
  border: 1px solid var(--ink-black);
  color: var(--ink-dark);
}

/* 主体内容 */
.drawer_content_body {
  display: flex;
  flex-direction: column;
  gap: 18px;
  padding-bottom: 24px;
}

/* 顶部影片信息横幅 */
.film_banner_card {
  display: flex;
  gap: 14px;
  padding: 14px;
  background: #ffffff;
  border: var(--border-ink-thick);
  border-radius: var(--radius-lg);
  box-shadow: var(--shadow-comic-sm);
}

.banner_poster_box {
  width: 86px;
  height: 126px;
  flex-shrink: 0;
  border: var(--border-ink);
  border-radius: var(--radius-sm);
  overflow: hidden;
  background: var(--paper-elevated);
  box-shadow: var(--shadow-comic-xs);
}

.banner_poster_img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

.banner_poster_fallback {
  width: 100%;
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 24px;
  color: var(--ink-medium);
  background: var(--paper-warm);
}

.banner_info_box {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.banner_title_row {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
}

.banner_title {
  margin: 0;
  font-size: 16px;
  font-weight: 900;
  color: var(--ink-black);
  line-height: 1.35;
  letter-spacing: -0.01em;
}

.banner_original_title {
  font-size: 12px;
  font-weight: 700;
  color: var(--ink-medium);
}

.banner_meta_badges {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
  margin-top: 2px;
}

.meta_badge {
  font-size: 11px;
  font-weight: 800;
  padding: 1px 6px;
  border-radius: var(--radius-sm);
  border: 1px solid var(--ink-black);
  background: var(--paper-warm);
  color: var(--ink-black);
}

.year_badge {
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
}

.rating_badge {
  display: flex;
  align-items: center;
  gap: 3px;
  background: #ffffff;
}

.star_icon {
  font-size: 11px;
  color: #d97706;
}

.genre_badge {
  background: #ffffff;
  color: var(--ink-dark);
}

.banner_overview_wrap {
  margin-top: 4px;
  position: relative;
}

.banner_overview_text {
  margin: 0;
  font-size: 12px;
  line-height: 1.5;
  color: var(--ink-medium);
  font-weight: 500;
  cursor: pointer;
}

.banner_overview_text.is_clamped {
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.overview_toggle_btn {
  display: inline-block;
  font-size: 11px;
  font-weight: 800;
  color: var(--ink-black);
  margin-top: 2px;
  cursor: pointer;
  text-decoration: underline;
}

.sources_key_notice {
  margin-bottom: 14px;
  padding: 10px 12px;
  border: 1.5px dashed var(--ink-black);
  border-radius: var(--radius-md);
  background: #fffbeb;
  font-size: 12px;
  font-weight: 600;
  line-height: 1.55;
  color: #78350f;
}

/* 磁力列表节标题 */
.sources_section_header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 4px;
}

.sources_header_left {
  display: flex;
  align-items: center;
  gap: 8px;
}

.sources_section_title {
  font-size: 13.5px;
  font-weight: 900;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: var(--ink-black);
}

.sources_count_pill {
  font-size: 11px;
  font-weight: 800;
  padding: 1px 7px;
  border-radius: 999px;
  background: var(--ink-black);
  color: #ffffff;
}

.sources_sort_tip {
  font-size: 11.5px;
  font-weight: 700;
  color: var(--ink-medium);
}

/* 列表加载状态 */
.sources_loading_state {
  padding: 40px 16px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  background: #ffffff;
  border: var(--border-ink-thick);
  border-radius: var(--radius-lg);
  box-shadow: var(--shadow-comic-sm);
  text-align: center;
}

.loading_spinner_box {
  width: 44px;
  height: 44px;
  border-radius: 50%;
  border: var(--border-ink);
  background: var(--paper-warm);
  display: grid;
  place-items: center;
  margin-bottom: 12px;
  box-shadow: var(--shadow-comic-xs);
}

.loading_spin_icon {
  font-size: 20px;
  color: var(--ink-black);
}

.loading_text {
  font-size: 14px;
  font-weight: 800;
  color: var(--ink-black);
  margin-bottom: 4px;
}

.loading_sub {
  font-size: 12px;
  color: var(--ink-medium);
}

/* 列表空状态 */
.sources_empty_box {
  padding: 36px 16px;
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  background: #ffffff;
  border: var(--border-ink-thick);
  border-radius: var(--radius-lg);
  box-shadow: var(--shadow-comic-sm);
}

.empty_tape_sm {
  position: absolute;
  top: 10px;
  right: 12px;
  font-size: 9.5px;
  font-weight: 800;
  padding: 2px 6px;
  background: var(--paper-warm);
  border: 1px solid var(--ink-black);
  border-radius: 3px;
  transform: rotate(1.5deg);
}

.empty_sources_icon {
  font-size: 36px;
  color: var(--ink-medium);
  margin-bottom: 10px;
}

.empty_sources_title {
  font-size: 14px;
  font-weight: 800;
  color: var(--ink-black);
  margin-bottom: 6px;
}

.empty_sources_desc {
  font-size: 12px;
  color: var(--ink-medium);
  max-width: 320px;
  line-height: 1.5;
}

/* 磁力卡片列表 */
.torrent_list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.torrent_card {
  padding: 12px 14px;
  background: #ffffff;
  border: var(--border-ink);
  border-radius: var(--radius-md);
  box-shadow: var(--shadow-comic-sm);
  display: flex;
  flex-direction: column;
  gap: 9px;
  transition:
    transform var(--anim-pop-duration) var(--ease-pop),
    box-shadow var(--anim-pop-duration) var(--ease-pop),
    border-color var(--transition-fast);
}

.torrent_card:hover {
  transform: translateY(-2px);
  border-color: var(--ink-black);
  box-shadow: var(--shadow-comic);
}

.torrent_card.is_top_score {
  border-left: 4px solid var(--ink-black);
}

/* 卡片顶栏徽章 */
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

/* 原始发布文件名 */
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

/* 次要标签栏 */
.torrent_secondary_tags {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}

.feature_badge {
  font-size: 10.5px;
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

.hdr_badge {
  border-color: var(--ink-black);
  color: var(--ink-black);
  font-weight: 800;
}

.group_badge {
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
}

/* 操作栏 */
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
  transition: all var(--transition-fast);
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
