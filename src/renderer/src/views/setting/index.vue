<template>
  <section ref="pageRef" class="page_view">
    <Header />

    <div class="page_body">
      <div class="setting_stack">
        <StorageNetwork class="motion_enter" />

        <div class="setting_card motion_enter">
          <div class="setting_section_title">
            <icon-close />
            <span>窗口与托盘</span>
          </div>

          <div class="setting_row">
            <div>
              <div class="setting_label">点击右上角 × 时</div>
              <div class="setting_desc">
                默认隐藏到系统托盘，下载任务继续后台运行。播放窗口不受此项影响，关闭播放窗只会关掉当前视频
              </div>
            </div>
            <a-radio-group
              :model-value="settingStore.settings.closeToTray !== false"
              type="button"
              size="medium"
              class="setting_close_action"
              @change="onCloseToTray"
            >
              <a-radio :value="true">隐藏到托盘</a-radio>
              <a-radio :value="false">退出应用</a-radio>
            </a-radio-group>
          </div>
        </div>

        <div class="setting_card motion_enter">
          <div class="setting_section_title">
            <icon-desktop />
            <span>外部播放器联动</span>
          </div>

          <div class="setting_row">
            <div>
              <div class="setting_label">当前外部播放器路径</div>
              <div class="setting_desc">
                {{
                  settingStore.settings.playerPath || "尚未指定播放器可执行文件"
                }}
              </div>
            </div>
            <a-button size="medium" @click="pickPlayer">
              <template #icon><icon-desktop /></template>
              手动指定路径
            </a-button>
          </div>

          <div class="setting_players_area">
            <div class="setting_players_title">已检测到的系统播放器：</div>

            <div
              v-if="settingStore.players.length"
              class="setting_players_list"
            >
              <a-button
                v-for="player in settingStore.players"
                :key="player.path"
                size="medium"
                :type="
                  settingStore.settings.playerPath === player.path
                    ? 'primary'
                    : 'secondary'
                "
                class="setting_player_btn"
                @click="settingStore.update({ playerPath: player.path })"
              >
                <template #icon>
                  <icon-check
                    v-if="settingStore.settings.playerPath === player.path"
                  />
                  <icon-play-arrow v-else />
                </template>
                使用 {{ player.name }}
              </a-button>
            </div>

            <div v-else class="setting_desc setting_empty_hint">
              未在常见路径自动探测到 PotPlayer / VLC /
              mpv，您可点击上方「手动指定路径」选择 exe 程序。
            </div>
          </div>
        </div>
      </div>
    </div>
  </section>
</template>

<script setup>
import { nextTick, onMounted, ref } from "vue";
import { Message } from "@arco-design/web-vue";
import { useSettingStore } from "@renderer/stores/setting";
import Header from "./Header.vue";
import StorageNetwork from "./StorageNetwork.vue";
import { playPageEnter } from "@renderer/utils/motion";

const settingStore = useSettingStore();
const pageRef = ref(null);

onMounted(async () => {
  await nextTick();
  playPageEnter(pageRef.value);
});

function onCloseToTray(value) {
  settingStore.update({ closeToTray: value !== false && value !== "false" });
}

async function pickPlayer() {
  const next = await window.magnetAPI.selectPlayer();
  settingStore.settings = next;
  if (next.playerPath) {
    Message.success("已指定外部播放器");
  }
}
</script>

<style scoped>
.setting_stack {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.setting_players_area {
  margin-top: 16px;
}

.setting_players_title {
  font-size: 13px;
  font-weight: 700;
  color: var(--ink-medium);
  margin-bottom: 10px;
}

.setting_players_list {
  display: flex;
  gap: 10px;
  flex-wrap: wrap;
}

.setting_player_btn {
  font-weight: 700 !important;
}

.setting_empty_hint {
  color: var(--ink-muted);
}

.setting_close_action {
  flex-shrink: 0;
}

.setting_close_action :deep(.arco-radio-button) {
  font-weight: 700;
}
</style>
