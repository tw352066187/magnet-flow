<template>
  <div class="page_shell">
    <aside class="side_nav">
      <div class="side_top">
        <div class="brand">
          <div class="brand_mark">M</div>
          <div>
            <div class="brand_name">MagnetFlow</div>
            <div class="brand_sub">磁力边下边播</div>
          </div>
        </div>

        <nav class="nav_list">
          <router-link class="nav_item" to="/">
            <icon-play-arrow :style="{ fontSize: '18px' }" />
            <span>播放任务</span>
          </router-link>
          <router-link class="nav_item" to="/history">
            <icon-history :style="{ fontSize: '18px' }" />
            <span>播放历史</span>
          </router-link>
          <router-link class="nav_item" to="/settings">
            <icon-settings :style="{ fontSize: '18px' }" />
            <span>应用设置</span>
          </router-link>
        </nav>
      </div>

      <!-- 侧边栏底部实时速率与状态卡片 -->
      <div class="side_footer">
        <div class="side_stat_row">
          <span>下载速率</span>
          <span class="side_stat_val" :style="{ color: totalDownloadSpeed > 0 ? 'var(--ok)' : 'var(--text-dim)' }">
            ↓ {{ formatSpeed(totalDownloadSpeed) }}
          </span>
        </div>
        <div class="side_stat_row">
          <span>上传速率</span>
          <span class="side_stat_val">
            ↑ {{ formatSpeed(totalUploadSpeed) }}
          </span>
        </div>
        <div class="side_stat_row">
          <span>活动任务</span>
          <span class="side_stat_val">{{ activeTasksCount }} / {{ torrentStore.tasks.length }}</span>
        </div>
      </div>
    </aside>

    <main class="page_main">
      <router-view />
    </main>
  </div>
</template>

<script setup>
import { computed, onMounted, onUnmounted } from 'vue'
import { useTorrentStore } from '@renderer/stores/torrent'
import { useSettingStore } from '@renderer/stores/setting'
import { formatSpeed } from '@renderer/utils/format'

const torrentStore = useTorrentStore()
const settingStore = useSettingStore()
let stopListen = null

const totalDownloadSpeed = computed(() => {
  return torrentStore.tasks.reduce((sum, task) => sum + (task.downloadSpeed || 0), 0)
})

const totalUploadSpeed = computed(() => {
  return torrentStore.tasks.reduce((sum, task) => sum + (task.uploadSpeed || 0), 0)
})

const activeTasksCount = computed(() => {
  return torrentStore.tasks.filter((task) => task.status === 'downloading').length
})

onMounted(async () => {
  await settingStore.load()
  await torrentStore.refresh()
  stopListen = window.magnetAPI.onTaskUpdate((tasks) => {
    torrentStore.setTasks(tasks)
  })
})

onUnmounted(() => {
  stopListen?.()
})
</script>

<style scoped>
.side_top {
  display: flex;
  flex-direction: column;
  gap: 20px;
}
</style>
