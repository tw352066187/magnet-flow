<template>
  <div class="magnet_box input_panel">
    <div class="magnet_input_header">
      <div class="magnet_title_box">
        <icon-link class="magnet_icon" />
        <span>输入磁力链接 / InfoHash</span>
      </div>

      <div class="magnet_quick_tags">
        <a-button size="mini" class="tag_btn" @click="handlePaste">
          <template #icon><icon-copy /></template>
          从剪贴板粘贴
        </a-button>
        <a-button size="mini" class="tag_btn" @click="draft = testMagnet">
          填入测试磁力
        </a-button>
        <a-button size="mini" class="tag_btn" @click="draft = sampleMagnet">
          填入 Sintel 样片
        </a-button>
        <a-button
          v-if="draft"
          size="mini"
          class="tag_btn tag_btn_clear"
          @click="draft = ''"
        >
          <template #icon><icon-close /></template>
          清空
        </a-button>
      </div>
    </div>

    <a-textarea
      v-model="draft"
      :auto-size="{ minRows: 4, maxRows: 4 }"
      :textarea-attrs="{ spellcheck: false, autocomplete: 'off' }"
      placeholder="在此粘贴磁力链接，例如 magnet:?xt=urn:btih:..."
      allow-clear
    />

    <div class="magnet_actions">
      <div class="magnet_hint">
        🎬 支持 MKV / MP4 / AVI / HEVC 等格式，解析元数据后即刻起播
      </div>
      <div class="magnet_btn_group">
        <a-button
          size="medium"
          class="action_btn_sub"
          :loading="torrentStore.adding"
          @click="emitAdd(false)"
        >
          <template #icon><icon-download /></template>
          加入下载
        </a-button>
        <a-button
          type="primary"
          size="medium"
          class="action_btn_main"
          :loading="torrentStore.adding"
          @click="emitAdd(true)"
        >
          <template #icon><icon-play-arrow /></template>
          立即播放
        </a-button>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref } from "vue";
import { Message } from "@arco-design/web-vue";
import { useTorrentStore } from "@renderer/stores/torrent";

const MAGNET_RE = /^magnet:\?xt=urn:btih:[a-z0-9]{32,40}/i;

function isValidMagnet(value = "") {
  return MAGNET_RE.test(value.trim());
}

const torrentStore = useTorrentStore();
const emit = defineEmits(["add"]);
const draft = ref("");
const sampleMagnet =
  "magnet:?xt=urn:btih:08ada5a7a6183aae1e09d831df6748d566095a10&dn=Sintel&tr=udp%3A%2F%2Fexplodie.org%3A6969&tr=udp%3A%2F%2Ftracker.coppersurfer.tk%3A6969&tr=udp%3A%2F%2Ftracker.empire-js.us%3A1337&tr=udp%3A%2F%2Ftracker.leechers-paradise.org%3A6969&tr=udp%3A%2F%2Ftracker.opentrackr.org%3A1337&tr=wss%3A%2F%2Ftracker.btorrent.xyz&tr=wss%3A%2F%2Ftracker.fastcast.nz&tr=wss%3A%2F%2Ftracker.openwebtorrent.com&ws=https%3A%2F%2Fwebtorrent.io%2Ftorrents%2F&xs=https%3A%2F%2Fwebtorrent.io%2Ftorrents%2Fsintel.torrent";
const testMagnet =
  "magnet:?xt=urn:btih:353ebe5b793466a48d472317032a439df081cbdd&dn=%5BSokudo%5D%20Re%20ZERO%20-%20Starting%20Life%20in%20Another%20World%20S04%20P01%20v2%20%5B1080p%20AV1%5D%5BDual%20Audio%5D%20%7C%20Re%3AZERO%20%7C%20ReZero%20%7C%20Re%20Zero%20Season%2004&tr=udp%3A%2F%2Fzer0day.ch%3A1337%2Fannounce&tr=udp%3A%2F%2Ftracker.publictracker.xyz%3A6969%2Fannounce&tr=udp%3A%2F%2Ftracker.opentrackr.org%3A1337%2Fannounce&tr=udp%3A%2F%2Fopen.demonii.com%3A1337%2Fannounce&tr=udp%3A%2F%2Fopen.stealth.si%3A80%2Fannounce&tr=udp%3A%2F%2Fwepzone.net%3A6969%2Fannounce&tr=udp%3A%2F%2Ftracker.torrent.eu.org%3A451%2Fannounce&tr=udp%3A%2F%2Ftracker.qu.ax%3A6969%2Fannounce&tr=udp%3A%2F%2Ftracker.peerfect.org%3A6969%2Fannounce&tr=udp%3A%2F%2Ftracker.filemail.com%3A6969%2Fannounce&tr=udp%3A%2F%2Ftracker.dler.org%3A6969%2Fannounce&tr=udp%3A%2F%2Ftracker.corpscorp.online%3A80%2Fannounce&tr=udp%3A%2F%2Ftracker.bittor.pw%3A1337%2Fannounce&tr=udp%3A%2F%2Ftracker.auctor.tv%3A6969%2Fannounce&tr=udp%3A%2F%2Ftracker.004430.xyz%3A1337%2Fannounce&tr=udp%3A%2F%2Ftracker-udp.gbitt.info%3A80%2Fannounce&tr=udp%3A%2F%2Ftorrents.tmtime.dev%3A6969%2Fannounce&tr=udp%3A%2F%2Ftorrentclub.online%3A54123%2Fannounce&tr=udp%3A%2F%2Ft.overflow.biz%3A6969%2Fannounce&tr=udp%3A%2F%2Fretracker01-msk-virt.corbina.net%3A80%2Fannounce&tr=udp%3A%2F%2Fbittorrent-tracker.e-n-c-r-y-p-t.net%3A1337%2Fannounce&tr=udp%3A%2F%2Fyuptracker-eu.gaijinent.com%3A27022%2Fannounce&tr=udp%3A%2F%2Fuabits.today%3A6990%2Fannounce&tr=udp%3A%2F%2Ftracker.wildkat.net%3A6969%2Fannounce&tr=udp%3A%2F%2Ftracker.t-1.org%3A6969%2Fannounce&tr=udp%3A%2F%2Ftracker.opentorrent.top%3A6969%2Fannounce&tr=udp%3A%2F%2Ftracker.hismz.cn%3A6969%2Fannounce&tr=udp%3A%2F%2Ftracker.gmi.gd%3A6969%2Fannounce&tr=udp%3A%2F%2Fseedpeer.net%3A6969%2Fannounce&tr=udp%3A%2F%2Fopen.ftorrent.com%3A443%2Fannounce&tr=udp%3A%2F%2Fevan.im%3A6969%2Fannounce&tr=udp%3A%2F%2Ftracker.bluefrog.pw%3A2710%2Fannounce&tr=udp%3A%2F%2Ftracker.breizh.pm%3A6969%2Fannounce&tr=udp%3A%2F%2Ftracker.dler.com%3A6969%2Fannounce";

async function handlePaste() {
  try {
    const text = await navigator.clipboard.readText();
    if (text) {
      draft.value = text.trim();
      Message.success("已从剪贴板粘贴");
    } else {
      Message.info("剪贴板为空");
    }
  } catch {
    Message.warning("无法读取剪贴板，请手动粘贴");
  }
}

function emitAdd(playNow) {
  const value = draft.value.trim();
  if (!isValidMagnet(value)) {
    Message.warning("请输入有效的磁力链接");
    return;
  }
  emit("add", value, playNow);
}

function clearDraft() {
  draft.value = "";
}

function fillTest() {
  draft.value = testMagnet;
}

function fillSample() {
  draft.value = sampleMagnet;
}

defineExpose({
  clearDraft,
  handlePaste,
  fillTest,
  fillSample,
});
</script>

<style scoped>
.magnet_box {
  padding: 18px 22px;
  margin-bottom: 24px;
}

.magnet_input_header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 12px;
  font-size: 14px;
  font-weight: 700;
  color: var(--ink-black);
}

.magnet_quick_tags {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.magnet_actions {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-top: 14px;
  flex-wrap: wrap;
}

.magnet_btn_group {
  display: flex;
  align-items: center;
  gap: 10px;
}

.magnet_title_box {
  display: flex;
  align-items: center;
  gap: 8px;
  font-weight: 800;
  font-size: 15px;
  color: var(--ink-black);
}

.magnet_icon {
  font-size: 16px;
  color: var(--ink-black);
}

.tag_btn {
  font-weight: 700 !important;
  border-radius: var(--radius-sm) !important;
}

.tag_btn_clear {
  border-style: dashed !important;
}

.magnet_hint {
  font-size: 13px;
  color: var(--ink-medium);
  font-weight: 600;
}

.action_btn_main {
  padding: 0 18px !important;
  font-size: 14px !important;
}

.action_btn_sub {
  padding: 0 16px !important;
  font-size: 14px !important;
}
</style>
