<template>
  <div class="magnet_box">
    <div class="magnet_input_header">
      <div
        style="display: flex; align-items: center; gap: 6px; font-weight: 500"
      >
        <icon-link :style="{ color: 'var(--accent)' }" />
        <span>输入磁力链接 / InfoHash</span>
      </div>

      <div class="magnet_quick_tags">
        <a-button size="mini" @click="handlePaste">
          <template #icon><icon-copy /></template>
          从剪贴板粘贴
        </a-button>
        <a-button size="mini" @click="draft = testMagnet">
          填入测试磁力
        </a-button>
        <a-button size="mini" @click="draft = sampleMagnet">
          填入 Sintel 样片
        </a-button>
        <a-button v-if="draft" size="mini" status="danger" @click="draft = ''">
          <template #icon><icon-close /></template>
          清空
        </a-button>
      </div>
    </div>

    <a-textarea
      v-model="draft"
      :auto-size="{ minRows: 3, maxRows: 5 }"
      :textarea-attrs="{ spellcheck: false, autocomplete: 'off' }"
      placeholder="在此粘贴磁力链接，例如 magnet:?xt=urn:btih:..."
      allow-clear
    />

    <div class="magnet_actions">
      <div style="font-size: 12px; color: var(--text-dim)">
        支持 MKV / MP4 / AVI / HEVC 等格式，解析元数据后即刻起播
      </div>
      <div class="magnet_btn_group">
        <a-button size="medium" :loading="adding" @click="emitAdd(false)">
          <template #icon><icon-download /></template>
          加入下载
        </a-button>
        <a-button
          type="primary"
          size="medium"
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

defineExpose({ clearDraft });
</script>
