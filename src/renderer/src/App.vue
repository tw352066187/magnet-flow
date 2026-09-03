<template>
  <div class="page_shell">
    <aside class="side_nav">
      <div class="brand">
        <div class="brand_mark">M</div>
        <div>
          <div class="brand_name">MagnetFlow</div>
          <div class="brand_sub">边下边播</div>
        </div>
      </div>
      <nav class="nav_list">
        <router-link class="nav_item" to="/">
          <icon-play-arrow /> 播放
        </router-link>
        <router-link class="nav_item" to="/history">
          <icon-history /> 历史
        </router-link>
        <router-link class="nav_item" to="/settings">
          <icon-settings /> 设置
        </router-link>
      </nav>
    </aside>
    <main class="page_main">
      <router-view />
    </main>
  </div>
</template>

<script setup>
import { onMounted, onUnmounted } from 'vue'
import { useTorrentStore } from '@renderer/stores/torrent'
import { useSettingStore } from '@renderer/stores/setting'

const torrentStore = useTorrentStore()
const settingStore = useSettingStore()
let stopListen = null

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
