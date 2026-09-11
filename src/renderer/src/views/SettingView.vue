<template>
  <section class="page_view">
    <header class="page_header">
      <h1 class="page_title">
        <icon-settings class="page_title_icon" />
        <span>应用设置</span>
      </h1>
      <p class="page_desc">
        自定义下载存储位置、同时下载数量、网络带宽限制以及外部播放器关联。
      </p>
    </header>

    <div class="page_body">
      <div class="setting_stack">
        <!-- 存储与网络设置 -->
        <div class="setting_card">
          <div class="setting_section_title">
            <icon-storage />
            <span>存储与网络</span>
          </div>

          <div class="setting_row">
            <div>
              <div class="setting_label">下载保存目录</div>
              <div class="setting_desc">
                {{ settingStore.settings.downloadPath || "未指定目录" }}
              </div>
            </div>
            <div class="setting_row_actions">
              <a-button
                size="medium"
                :disabled="!settingStore.settings.downloadPath"
                @click="onOpenDownloadDir"
              >
                <template #icon><icon-launch /></template>
                打开目录
              </a-button>
              <a-button size="medium" @click="settingStore.selectDownloadDir()">
                <template #icon><icon-folder /></template>
                更改目录
              </a-button>
            </div>
          </div>

          <div class="setting_row">
            <div>
              <div class="setting_label">上传速率限制</div>
              <div class="setting_desc">
                限制 P2P 上行带宽占用，设为 0 表示不限速（默认 1 MB/s）
              </div>
            </div>
            <a-input-number
              :model-value="
                Math.round((settingStore.settings.uploadLimit || 0) / 1024)
              "
              :min="0"
              :max="102400"
              :step="64"
              size="medium"
              class="setting_number_input"
              @change="onUploadLimit"
            >
              <template #suffix>KB/s</template>
            </a-input-number>
          </div>

          <div class="setting_row">
            <div>
              <div class="setting_label">下载速率限制</div>
              <div class="setting_desc">
                限制 P2P 下行带宽占用，设为 0 表示不限速
              </div>
            </div>
            <a-input-number
              :model-value="
                settingStore.settings.downloadLimit > 0
                  ? Math.round(settingStore.settings.downloadLimit / 1024)
                  : 0
              "
              :min="0"
              :max="102400"
              :step="64"
              size="medium"
              class="setting_number_input"
              @change="onDownloadLimit"
            >
              <template #suffix>KB/s</template>
            </a-input-number>
          </div>

          <div class="setting_row">
            <div>
              <div class="setting_label">同时下载任务数</div>
              <div class="setting_desc">
                超出数量的任务将排队等待，有空闲名额后自动开始（默认 3，最多
                10）
              </div>
            </div>
            <a-input-number
              :model-value="settingStore.settings.maxConcurrentDownloads || 3"
              :min="1"
              :max="10"
              :step="1"
              :precision="0"
              size="medium"
              class="setting_number_input"
              @change="onMaxConcurrentDownloads"
            />
          </div>

          <div class="setting_row">
            <div>
              <div class="setting_label">BT 监听端口</div>
              <div class="setting_desc">
                固定端口有助于 UPnP 映射与被动入站连接（默认 4240）
              </div>
            </div>
            <a-input-number
              :model-value="settingStore.settings.listenPort || 4240"
              :min="1024"
              :max="65535"
              :step="1"
              size="medium"
              class="setting_number_input"
              @change="onListenPort"
            />
          </div>

          <div class="setting_row">
            <div>
              <div class="setting_label">SOCKS5 代理</div>
              <div class="setting_desc">
                留空则自动检测 Clash / 系统代理；手动填写可覆盖自动检测
              </div>
            </div>
            <a-input
              v-model="socksProxyDraft"
              placeholder="留空自动检测"
              allow-clear
              size="medium"
              class="setting_proxy_input"
              @change="onSocksProxy"
            />
          </div>

          <div class="setting_row">
            <div>
              <div class="setting_label">TorrentClaw API Key</div>
              <div class="setting_desc">
                未配置时只能浏览片源，无法获取磁力。保存在本机，可在
                torrentclaw.com 注册免费获取
              </div>
            </div>
            <a-input-password
              v-model="apiKeyDraft"
              placeholder="tc_ 开头的 API Key"
              allow-clear
              size="medium"
              class="setting_key_input"
              :input-attrs="{ autocomplete: 'off', spellcheck: false }"
              @change="onApiKey"
            />
          </div>

          <div class="setting_row">
            <div>
              <div class="setting_label">退出应用时清理临时缓存</div>
              <div class="setting_desc">
                适合仅在线观看、不需要保留已下载视频文件的场景
              </div>
            </div>
            <a-switch
              :model-value="settingStore.settings.deleteOnExit"
              type="round"
              @change="(value) => settingStore.update({ deleteOnExit: value })"
            />
          </div>

          <div class="setting_row">
            <div>
              <div class="setting_label">重置下载引擎会话</div>
              <div class="setting_desc">
                卸载重装不会清理这份本地缓存。若所有磁力都提示「没有可识别的视频文件」，可在此重建会话
              </div>
            </div>
            <a-button
              size="medium"
              :loading="resettingSession"
              :disabled="resettingSession"
              @click="onResetEngineSession"
            >
              <template #icon><icon-refresh /></template>
              重置会话
            </a-button>
          </div>
        </div>

        <!-- 窗口与托盘 -->
        <div class="setting_card">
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

        <!-- 外部播放器设置 -->
        <div class="setting_card">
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
import { onUnmounted, ref, watch } from "vue";
import { Message, Modal } from "@arco-design/web-vue";
import { useSettingStore } from "@renderer/stores/setting";

const settingStore = useSettingStore();
const resettingSession = ref(false);

// 本地草稿：避免受控 :model-value 被任务轮询重渲染清空，导致安装包里无法输入
const socksProxyDraft = ref("");
const apiKeyDraft = ref("");

watch(
  () => settingStore.settings.socksProxy,
  (value) => {
    socksProxyDraft.value = value || "";
  },
  { immediate: true },
);

watch(
  () => settingStore.settings.torrentClawApiKey,
  (value) => {
    apiKeyDraft.value = value || "";
  },
  { immediate: true },
);

function persistDrafts() {
  const socksProxy = String(socksProxyDraft.value || "").trim();
  const torrentClawApiKey = String(apiKeyDraft.value || "").trim();
  const current = settingStore.settings;
  if (
    socksProxy === (current.socksProxy || "") &&
    torrentClawApiKey === (current.torrentClawApiKey || "")
  ) {
    return;
  }
  settingStore.update({ socksProxy, torrentClawApiKey });
}

function onUploadLimit(kb) {
  settingStore.update({ uploadLimit: Number(kb) * 1024 });
}

function onDownloadLimit(kb) {
  const value = Number(kb);
  settingStore.update({ downloadLimit: value > 0 ? value * 1024 : -1 });
}

function onMaxConcurrentDownloads(value) {
  const n = Math.min(10, Math.max(1, Math.round(Number(value) || 3)));
  settingStore.update({ maxConcurrentDownloads: n });
}

function onListenPort(port) {
  settingStore.update({ listenPort: Number(port) || 4240 });
}

function onSocksProxy(value) {
  socksProxyDraft.value = String(value || "");
  settingStore.update({ socksProxy: String(value || "").trim() });
}

function onApiKey(value) {
  apiKeyDraft.value = String(value || "");
  settingStore.update({ torrentClawApiKey: String(value || "").trim() });
}

function onCloseToTray(value) {
  settingStore.update({ closeToTray: value !== false && value !== "false" });
}

onUnmounted(() => {
  persistDrafts();
});

async function onOpenDownloadDir() {
  try {
    await settingStore.openDownloadDir();
  } catch (error) {
    Message.error(error.message || "打开目录失败");
  }
}

async function onResetEngineSession() {
  Modal.confirm({
    title: "重置下载引擎会话？",
    content:
      "将清除本地种子会话缓存并重新解析任务。当前播放会中断，已下载的视频文件不会删除。",
    okText: "重置",
    cancelText: "取消",
    onOk: async () => {
      resettingSession.value = true;
      try {
        await settingStore.resetEngineSession();
        Message.success("引擎会话已重置，正在重新获取元数据");
      } catch (error) {
        Message.error(error.message || "重置失败");
        throw error;
      } finally {
        resettingSession.value = false;
      }
    },
  });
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
.page_title_icon {
  color: var(--ink-black);
}

.setting_row_actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-shrink: 0;
}

.setting_number_input {
  width: 170px;
}

.setting_proxy_input,
.setting_key_input {
  width: 280px;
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
