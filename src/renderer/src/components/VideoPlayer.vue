<template>
  <div
    ref="shellRef"
    class="video_shell"
    @mousemove="showControls"
    @mouseleave="maybeHideControls"
  >
    <video
      ref="videoRef"
      :src="src"
      @timeupdate="onTimeUpdate"
      @loadedmetadata="onLoaded"
      @waiting="buffering = true"
      @playing="buffering = false"
      @canplay="buffering = false"
      @error="onError"
      @click="togglePlay"
    />

    <div v-if="buffering" class="video_overlay">
      <div>缓冲中，正在拉取数据块…</div>
    </div>
    <div v-if="unsupported" class="video_overlay" style="pointer-events: auto">
      <div style="text-align: center; max-width: 420px">
        <p>内置播放器无法解码当前格式（常见于 MKV / HEVC / DTS）。</p>
        <a-button type="primary" @click="$emit('fallback')">用外部播放器打开</a-button>
      </div>
    </div>

    <div v-show="controlsVisible" class="video_controls">
      <div class="progress_track" @click="seekByEvent">
        <span
          v-for="(range, index) in buffers"
          :key="index"
          class="progress_buffer"
          :style="{ left: `${range.start * 100}%`, width: `${(range.end - range.start) * 100}%` }"
        />
        <span class="progress_played" :style="{ width: `${playedRatio * 100}%` }" />
      </div>
      <div class="control_row">
        <a-button size="mini" @click="togglePlay">
          {{ paused ? '播放' : '暂停' }}
        </a-button>
        <span>{{ formatDuration(currentTime) }} / {{ formatDuration(duration) }}</span>
        <a-slider
          :model-value="volume"
          :max="1"
          :step="0.01"
          style="width: 120px"
          @change="setVolume"
        />
        <span class="control_spacer" />
        <a-select :model-value="playbackRate" size="mini" style="width: 88px" @change="setRate">
          <a-option :value="0.75">0.75x</a-option>
          <a-option :value="1">1.0x</a-option>
          <a-option :value="1.25">1.25x</a-option>
          <a-option :value="1.5">1.5x</a-option>
          <a-option :value="2">2.0x</a-option>
        </a-select>
        <a-button size="mini" @click="toggleFullscreen">全屏</a-button>
      </div>
    </div>
  </div>
</template>

<script setup>
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { formatDuration } from '@renderer/utils/format'

const props = defineProps({
  src: {
    type: String,
    default: '',
  },
  startTime: {
    type: Number,
    default: 0,
  },
})

const emit = defineEmits(['time', 'fallback', 'duration'])

const videoRef = ref(null)
const shellRef = ref(null)
const paused = ref(true)
const buffering = ref(true)
const unsupported = ref(false)
const currentTime = ref(0)
const duration = ref(0)
const volume = ref(1)
const playbackRate = ref(1)
const buffers = ref([])
const controlsVisible = ref(true)
let hideTimer = null

const playedRatio = computed(() => (duration.value ? currentTime.value / duration.value : 0))

watch(() => props.src, () => {
  unsupported.value = false
  buffering.value = true
  currentTime.value = 0
})

function refreshBuffers() {
  const video = videoRef.value
  if (!video || !video.duration) {
    buffers.value = []
    return
  }
  const next = []
  for (let i = 0; i < video.buffered.length; i += 1) {
    next.push({
      start: video.buffered.start(i) / video.duration,
      end: video.buffered.end(i) / video.duration,
    })
  }
  buffers.value = next
}

function onTimeUpdate() {
  const video = videoRef.value
  currentTime.value = video.currentTime
  paused.value = video.paused
  refreshBuffers()
  emit('time', video.currentTime, video.duration)
}

function onLoaded() {
  const video = videoRef.value
  duration.value = video.duration || 0
  emit('duration', duration.value)
  if (props.startTime > 0 && props.startTime < duration.value - 2) {
    video.currentTime = props.startTime
  }
  video.play().catch(() => {})
  paused.value = video.paused
}

function onError() {
  const error = videoRef.value?.error
  if (error?.code === 4 || error?.code === MediaError.MEDIA_ERR_SRC_NOT_SUPPORTED) {
    unsupported.value = true
    buffering.value = false
    emit('fallback')
  }
}

function togglePlay() {
  const video = videoRef.value
  if (!video || unsupported.value) {
    return
  }
  if (video.paused) {
    video.play()
  } else {
    video.pause()
  }
  paused.value = video.paused
}

function seekByEvent(event) {
  const video = videoRef.value
  if (!video?.duration) {
    return
  }
  const rect = event.currentTarget.getBoundingClientRect()
  const ratio = (event.clientX - rect.left) / rect.width
  video.currentTime = ratio * video.duration
  buffering.value = true
}

function setVolume(value) {
  volume.value = value
  if (videoRef.value) {
    videoRef.value.volume = value
  }
}

function setRate(value) {
  playbackRate.value = value
  if (videoRef.value) {
    videoRef.value.playbackRate = value
  }
}

function toggleFullscreen() {
  if (document.fullscreenElement) {
    document.exitFullscreen()
    return
  }
  shellRef.value?.requestFullscreen?.()
}

function showControls() {
  controlsVisible.value = true
  clearTimeout(hideTimer)
  hideTimer = setTimeout(() => {
    if (!paused.value) {
      controlsVisible.value = false
    }
  }, 2200)
}

function maybeHideControls() {
  if (!paused.value) {
    controlsVisible.value = false
  }
}

function onKeydown(event) {
  const video = videoRef.value
  if (!video) {
    return
  }
  if (event.code === 'Space') {
    event.preventDefault()
    togglePlay()
  } else if (event.code === 'ArrowLeft') {
    video.currentTime = Math.max(0, video.currentTime - 5)
  } else if (event.code === 'ArrowRight') {
    video.currentTime = video.currentTime + 5
    buffering.value = true
  } else if (event.code === 'ArrowUp') {
    setVolume(Math.min(1, volume.value + 0.05))
  } else if (event.code === 'ArrowDown') {
    setVolume(Math.max(0, volume.value - 0.05))
  } else if (event.key.toLowerCase() === 'f') {
    toggleFullscreen()
  } else if (event.key.toLowerCase() === 'm') {
    video.muted = !video.muted
  }
}

onMounted(() => {
  window.addEventListener('keydown', onKeydown)
})

onUnmounted(() => {
  window.removeEventListener('keydown', onKeydown)
  clearTimeout(hideTimer)
})

defineExpose({
  getCurrentTime: () => videoRef.value?.currentTime || 0,
  getDuration: () => videoRef.value?.duration || 0,
})
</script>
