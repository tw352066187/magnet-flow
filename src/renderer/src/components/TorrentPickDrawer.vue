<template>
  <a-drawer
    :visible="visible"
    :width="460"
    unmount-on-close
    :footer="false"
    class="torrent_drawer"
    @update:visible="$emit('update:visible', $event)"
  >
    <template #title>
      <div class="torrent_drawer_title">
        <span>{{ item?.title || "选择磁力源" }}</span>
        <span v-if="item?.year" class="torrent_drawer_year">{{
          item.year
        }}</span>
      </div>
    </template>

    <div v-if="item" class="torrent_drawer_body">
      <p v-if="item.overview" class="torrent_drawer_overview">
        {{ item.overview }}
      </p>

      <div v-if="loading" class="torrent_drawer_status">正在获取磁力列表…</div>
      <div v-else-if="!torrents.length" class="torrent_drawer_status">
        暂无可用磁力
      </div>

      <ul v-else class="torrent_list">
        <li
          v-for="torrent in torrents"
          :key="torrent.infoHash"
          class="torrent_item"
        >
          <div class="torrent_item_main">
            <div class="torrent_item_name" :title="torrent.rawTitle">
              {{ torrent.rawTitle }}
            </div>
            <div class="torrent_item_tags">
              <span v-if="episodeLabel(torrent)" class="torrent_tag">
                {{ episodeLabel(torrent) }}
              </span>
              <span v-if="torrent.quality" class="torrent_tag">{{
                torrent.quality
              }}</span>
              <span v-if="torrent.codec" class="torrent_tag">{{
                torrent.codec
              }}</span>
              <span v-if="torrent.sourceType" class="torrent_tag">
                {{ torrent.sourceType }}
              </span>
              <span v-if="torrent.hdrType" class="torrent_tag">{{
                torrent.hdrType
              }}</span>
              <span class="torrent_tag">{{
                formatSize(torrent.sizeBytes)
              }}</span>
              <span class="torrent_tag">↑ {{ torrent.seeders ?? 0 }}</span>
              <span v-if="torrent.qualityScore != null" class="torrent_tag">
                评分 {{ torrent.qualityScore }}
              </span>
              <span v-if="languageText(torrent)" class="torrent_tag">
                {{ languageText(torrent) }}
              </span>
            </div>
          </div>
          <div class="torrent_item_actions">
            <a-button
              size="mini"
              :loading="actingHash === torrent.infoHash && actingMode === 'add'"
              :disabled="Boolean(actingHash)"
              @click="$emit('add', torrent)"
            >
              加入下载
            </a-button>
            <a-button
              type="primary"
              size="mini"
              :loading="
                actingHash === torrent.infoHash && actingMode === 'play'
              "
              :disabled="Boolean(actingHash)"
              @click="$emit('play', torrent)"
            >
              立即播放
            </a-button>
          </div>
        </li>
      </ul>
    </div>
  </a-drawer>
</template>

<script setup>
import { computed } from "vue";
import { formatBytes } from "@renderer/utils/format";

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

const torrents = computed(() => {
  const list = [...(props.item?.torrents || [])];
  list.sort((a, b) => {
    const score = (b.qualityScore || 0) - (a.qualityScore || 0);
    if (score) {
      return score;
    }
    return (b.seeders || 0) - (a.seeders || 0);
  });
  return list;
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
    return `S${season}`;
  }
  return `S${season}E${String(torrent.episode).padStart(2, "0")}`;
}

function languageText(torrent) {
  const langs = (torrent.languages || []).filter(Boolean);
  return langs.length ? langs.join("/").toUpperCase() : "";
}
</script>

<style scoped>
.torrent_drawer_title {
  display: flex;
  align-items: baseline;
  gap: 8px;
  font-weight: 800;
}

.torrent_drawer_year {
  font-size: 13px;
  color: var(--ink-medium);
  font-weight: 700;
}

.torrent_drawer_overview {
  margin: 0 0 16px;
  font-size: 13px;
  line-height: 1.55;
  color: var(--ink-medium);
}

.torrent_drawer_status {
  padding: 28px 8px;
  text-align: center;
  color: var(--ink-medium);
  font-weight: 700;
}

.torrent_list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.torrent_item {
  border: var(--border-ink-thin);
  border-radius: var(--radius-md);
  padding: 12px;
  background: var(--paper-warm);
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.torrent_item_name {
  font-size: 13px;
  font-weight: 800;
  color: var(--ink-black);
  line-height: 1.4;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.torrent_item_tags {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 8px;
}

.torrent_tag {
  font-size: 11px;
  font-weight: 800;
  color: var(--ink-dark);
  background: #ffffff;
  border: 1px solid var(--ink-black);
  border-radius: 999px;
  padding: 1px 8px;
}

.torrent_item_actions {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}
</style>
