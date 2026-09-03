<template>
  <section>
    <h1 class="page_title">设置</h1>
    <p class="page_desc">下载位置、带宽和外部播放器都在这里。</p>
    <div class="setting_stack">
      <div class="setting_card">
        <div class="setting_row">
          <div>
            <div>下载目录</div>
            <div class="task_meta">{{ settingStore.settings.downloadPath }}</div>
          </div>
          <a-button @click="settingStore.selectDownloadDir()">更改</a-button>
        </div>
        <div class="setting_row">
          <div>
            <div>上传限速</div>
            <div class="task_meta">避免占满上行带宽，默认 128 KB/s</div>
          </div>
          <a-input-number
            :model-value="Math.round((settingStore.settings.uploadLimit || 0) / 1024)"
            :min="0"
            :max="10240"
            style="width: 160px"
            @change="onUploadLimit"
          >
            <template #suffix>KB/s</template>
          </a-input-number>
        </div>
        <div class="setting_row">
          <div>
            <div>退出时删除临时文件</div>
            <div class="task_meta">适合只看不留的场景</div>
          </div>
          <a-switch
            :model-value="settingStore.settings.deleteOnExit"
            @change="(value) => settingStore.update({ deleteOnExit: value })"
          />
        </div>
      </div>

      <div class="setting_card">
        <div class="setting_row">
          <div>
            <div>外部播放器</div>
            <div class="task_meta">{{ settingStore.settings.playerPath || '尚未指定' }}</div>
          </div>
        </div>
        <div class="task_actions" style="padding-bottom: 8px">
          <a-button
            v-for="player in settingStore.players"
            :key="player.path"
            size="small"
            @click="settingStore.update({ playerPath: player.path })"
          >
            使用 {{ player.name }}
          </a-button>
          <a-button size="small" @click="pickPlayer">手动指定</a-button>
        </div>
        <div v-if="!settingStore.players.length" class="task_meta">
          未自动探测到 PotPlayer / VLC / mpv，请手动指定可执行文件。
        </div>
      </div>
    </div>
  </section>
</template>

<script setup>
import { Message } from '@arco-design/web-vue'
import { useSettingStore } from '@renderer/stores/setting'

const settingStore = useSettingStore()

function onUploadLimit(kb) {
  settingStore.update({ uploadLimit: Number(kb) * 1024 })
}

async function pickPlayer() {
  const next = await window.magnetAPI.selectPlayer()
  settingStore.settings = next
  if (next.playerPath) {
    Message.success('已指定外部播放器')
  }
}
</script>
