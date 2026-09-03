<template>
  <section class="player_page">
    <div class="player_toolbar">
      <div>
        <a-button size="small" @click="router.push('/')">返回</a-button>
        <div class="player_title">{{ current?.selectedFileName || current?.name || '加载中…' }}</div>
      </div>
      <div class="task_actions">
        <a-select
          v-if="current?.videos?.length > 1"
          :model-value="fileIndex"
          size="small"
          style="width: 280px"
          @change="onSelectFile"
        >
          <a-option v-for="file in current.videos" :key="file.index" :value="file.index">
            {{ file.name }}
          </a-option>
        </a-select>
        <a-button size="small" @click="loadSubtitle">加载字幕</a-button>
        <a-button size="small" type="primary" @click="openExternal">外部播放器</a-button>
      </div>
    </div>

    <div v-if="current && !current.html5Friendly && current.streamUrl" class="fallback_banner">
      <span>当前文件更可能需要外部播放器（如 MKV / HEVC）。可先尝试内置播放，失败后一键切换。</span>
      <a-button size="small" @click="openExternal">立即用外部播放器</a-button>
    </div>

    <VideoPlayer
      v-if="current?.streamUrl"
      ref="playerRef"
      :src="current.streamUrl"
      :start-time="startTime"
      @time="onTime"
      @fallback="onUnsupported"
      @duration="duration = $event"
    />
    <div v-else class="video_shell video_overlay">正在准备播放地址，请稍候…</div>
  </section>
</template>

<script setup>
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { Message } from '@arco-design/web-vue'
import VideoPlayer from '@renderer/components/VideoPlayer.vue'
import { useTorrentStore } from '@renderer/stores/torrent'
import { useSettingStore } from '@renderer/stores/setting'
import { srtToVtt } from '@renderer/utils/format'

const route = useRoute()
const router = useRouter()
const torrentStore = useTorrentStore()
const settingStore = useSettingStore()
const playerRef = ref(null)
const startTime = ref(0)
const duration = ref(0)
const subtitleUrl = ref('')
let saveTimer = null

const infoHash = computed(() => String(route.params.infoHash || ''))
const fileIndex = computed(() => Number(route.query.file || 0))
const current = computed(() => torrentStore.getTask(infoHash.value))

watch(
  () => [infoHash.value, fileIndex.value],
  async () => {
    if (!infoHash.value) {
      return
    }
    startTime.value = await window.magnetAPI.getPosition(infoHash.value, fileIndex.value)
  },
  { immediate: true },
)

async function onSelectFile(index) {
  await torrentStore.selectFile(infoHash.value, index)
  router.replace({ params: { infoHash: infoHash.value }, query: { file: String(index) } })
}

async function persistHistory(currentTime) {
  const task = current.value
  if (!task) {
    return
  }
  await settingStore.saveHistory({
    infoHash: task.infoHash,
    magnetUri: task.magnetUri,
    name: task.name,
    fileIndex: task.selectedFileIndex,
    fileName: task.selectedFileName,
    currentTime,
    duration: duration.value,
  })
}

function onTime(currentTime, total) {
  duration.value = total
  clearTimeout(saveTimer)
  saveTimer = setTimeout(() => persistHistory(currentTime), 1200)
}

async function onUnsupported() {
  Message.warning('内置内核无法播放该格式')
}

async function openExternal() {
  const task = current.value
  if (!task?.streamUrl) {
    Message.warning('播放地址尚未就绪')
    return
  }
  try {
    await window.magnetAPI.openExternalPlayer(task.streamUrl, settingStore.settings.playerPath)
  } catch (error) {
    Message.error(error.message || '无法打开外部播放器，请到设置中指定路径')
  }
}

async function loadSubtitle() {
  const file = await window.magnetAPI.openSubtitle()
  if (!file) {
    return
  }
  if (subtitleUrl.value) {
    URL.revokeObjectURL(subtitleUrl.value)
  }
  const vtt = srtToVtt(file.content)
  subtitleUrl.value = URL.createObjectURL(new Blob([vtt], { type: 'text/vtt' }))
  const video = document.querySelector('video')
  if (!video) {
    return
  }
  video.querySelectorAll('track').forEach((track) => track.remove())
  const track = document.createElement('track')
  track.kind = 'subtitles'
  track.label = file.name
  track.srclang = 'zh'
  track.src = subtitleUrl.value
  track.default = true
  video.appendChild(track)
  Message.success('字幕已加载')
}

onBeforeUnmount(() => {
  const time = playerRef.value?.getCurrentTime() || 0
  persistHistory(time)
  if (subtitleUrl.value) {
    URL.revokeObjectURL(subtitleUrl.value)
  }
})
</script>
