<template>
  <article class="task_card">
    <div>
      <div class="task_name">{{ task.name }}</div>
      <a-progress
        :percent="Math.min(1, Math.max(0, Number(task.progress || 0)))"
        :status="task.status === 'error' ? 'danger' : undefined"
        :show-text="false"
        size="small"
      />
      <div class="task_meta">
        <span>
          <i class="status_dot" :class="`is_${task.status}`" />
          {{ statusText }}
        </span>
        <span>{{ formatPercent(task.progress) }}</span>
        <span>↓ {{ formatSpeed(task.downloadSpeed) }}</span>
        <span>↑ {{ formatSpeed(task.uploadSpeed) }}</span>
        <span>{{ task.numPeers || 0 }} 个节点</span>
        <span>{{ formatBytes(task.downloaded) }} / {{ formatBytes(task.length) }}</span>
      </div>
      <div v-if="task.errorMessage" class="task_meta">{{ task.errorMessage }}</div>
    </div>
    <div class="task_actions">
      <a-button type="primary" size="small" :disabled="!task.ready" @click="$emit('play', task)">
        播放
      </a-button>
      <a-button
        v-if="task.status === 'paused'"
        size="small"
        @click="$emit('resume', task)"
      >
        继续
      </a-button>
      <a-button v-else size="small" :disabled="!task.ready" @click="$emit('pause', task)">
        暂停
      </a-button>
      <a-popconfirm content="删除任务并清除已下载文件？" @ok="$emit('remove', task, true)">
        <a-button size="small" status="danger">删除</a-button>
      </a-popconfirm>
    </div>
  </article>
</template>

<script setup>
import { computed } from 'vue'
import { formatBytes, formatPercent, formatSpeed, STATUS_TEXT } from '@renderer/utils/format'

const props = defineProps({
  task: {
    type: Object,
    required: true,
  },
})

defineEmits(['play', 'pause', 'resume', 'remove'])

const statusText = computed(() => STATUS_TEXT[props.task.status] || props.task.status)
</script>
