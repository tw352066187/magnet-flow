<template>
  <div class="magnet_box">
    <a-textarea
      v-model="draft"
      :auto-size="{ minRows: 3, maxRows: 6 }"
      placeholder="在此粘贴磁力链接，例如 magnet:?xt=urn:btih:..."
    />
    <div class="magnet_actions">
      <a-button type="primary" :loading="adding" @click="emitAdd(false)">
        添加任务
      </a-button>
      <a-button type="primary" status="warning" :loading="adding" @click="emitAdd(true)">
        添加并播放
      </a-button>
      <a-button @click="draft = testMagnet">填入测试磁力</a-button>
      <a-button @click="draft = sampleMagnet">填入 Sintel 样片</a-button>
    </div>
  </div>
</template>

<script setup>
import { ref } from 'vue'
import { Message } from '@arco-design/web-vue'
import { isValidMagnet, SAMPLE_MAGNET, TEST_MAGNET } from '@renderer/utils/magnet'

defineProps({
  adding: {
    type: Boolean,
    default: false,
  },
})

const emit = defineEmits(['add'])
const draft = ref('')
const sampleMagnet = SAMPLE_MAGNET
const testMagnet = TEST_MAGNET

function emitAdd(playNow) {
  const value = draft.value.trim()
  if (!isValidMagnet(value)) {
    Message.warning('请输入有效的磁力链接')
    return
  }
  emit('add', value, playNow)
}
</script>
