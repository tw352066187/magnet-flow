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
          :loading="adding"
          @click="emitAdd(false)"
        >
          <template #icon><icon-download /></template>
          加入下载
        </a-button>
        <a-button
          type="primary"
          size="medium"
          class="action_btn_main"
          :loading="adding"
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
import {
  isValidMagnet,
  SAMPLE_MAGNET,
  TEST_MAGNET,
} from "@renderer/utils/magnet";

defineProps({
  adding: {
    type: Boolean,
    default: false,
  },
});

const emit = defineEmits(["add"]);
const draft = ref("");
const sampleMagnet = SAMPLE_MAGNET;
const testMagnet = TEST_MAGNET;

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
