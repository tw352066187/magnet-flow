<template>
  <section>
    <h1 class="page_title">播放历史</h1>
    <p class="page_desc">从上次停下的位置继续看。</p>
    <div class="history_list">
      <article v-for="item in settingStore.history" :key="`${item.infoHash}-${item.fileIndex}`" class="history_card">
        <div class="task_name">{{ item.fileName || item.name }}</div>
        <div class="task_meta">
          <span>看到 {{ formatDuration(item.currentTime) }} / {{ formatDuration(item.duration) }}</span>
        </div>
        <div class="task_actions" style="margin-top: 12px">
          <a-button type="primary" size="small" @click="resume(item)">继续播放</a-button>
        </div>
      </article>
      <div v-if="!settingStore.history.length" class="empty_state magnet_box">暂无播放记录</div>
    </div>
    <a-button v-if="settingStore.history.length" status="danger" style="margin-top: 16px" @click="settingStore.clearHistory()">
      清空历史
    </a-button>
  </section>
</template>

<script setup>
import { useRouter } from 'vue-router'
import { Message } from '@arco-design/web-vue'
import { useSettingStore } from '@renderer/stores/setting'
import { useTorrentStore } from '@renderer/stores/torrent'
import { formatDuration } from '@renderer/utils/format'

const router = useRouter()
const settingStore = useSettingStore()
const torrentStore = useTorrentStore()

async function resume(item) {
  try {
    if (!torrentStore.getTask(item.infoHash) && item.magnetUri) {
      await torrentStore.addMagnet(item.magnetUri)
    }
    router.push({
      name: 'player',
      params: { infoHash: item.infoHash },
      query: { file: String(item.fileIndex || 0) },
    })
  } catch (error) {
    Message.error(error.message || '恢复播放失败')
  }
}
</script>
