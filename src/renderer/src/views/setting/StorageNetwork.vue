<template>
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
          限制 P2P 上行带宽占用，设为 0
          表示不限速（默认不限速；上传限得越低，下载可能越慢）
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
        <div class="setting_label">无下载时关闭上行</div>
        <div class="setting_desc">
          开启后，没有正在下载的任务时停止做种；有下载时按上方限速上传。默认关闭，任务下完后仍会继续给别人传
        </div>
      </div>
      <a-switch
        :model-value="Boolean(settingStore.settings.stopUploadWhenIdle)"
        type="round"
        @change="onStopUploadWhenIdle"
      />
    </div>

    <div class="setting_row">
      <div>
        <div class="setting_label">下载速率限制</div>
        <div class="setting_desc">限制 P2P 下行带宽占用，设为 0 表示不限速</div>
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
          超出数量的任务将排队等待，有空闲名额后自动开始（默认 3，最多 10）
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

    <div class="setting_row setting_row_proxy">
      <div class="setting_proxy_copy">
        <div class="setting_label">SOCKS5 代理</div>
        <div class="setting_desc">
          留空自动检测，用于搜索和 HTTP
          拉种子。连节点默认直连，通常比走代理更快更稳。手动填写才会让下载走代理，可能连不上
          DHT。连不上节点时请留空、关掉 Clash TUN，再点重新检测。
        </div>
        <div class="setting_proxy_status">{{ proxyStatusText }}</div>
        <div v-if="proxyStatus?.tunEnabled" class="setting_proxy_tun_warn">
          检测到 Clash TUN（虚拟网卡）仍开启，会劫持 DHT / 节点连接。请关闭
          TUN，或在 Clash 中让本应用 / rqbit.exe 直连，然后再点重新检测。
        </div>
      </div>
      <div class="setting_proxy_actions">
        <a-input
          v-model="socksProxyDraft"
          placeholder="留空自动检测"
          allow-clear
          size="medium"
          class="setting_proxy_input"
          :disabled="redetecting"
          @change="onSocksProxy"
        />
        <a-button
          size="medium"
          :loading="redetecting"
          :disabled="redetecting"
          @click="onRedetect"
        >
          <template #icon><icon-refresh /></template>
          重新检测并重启引擎
        </a-button>
      </div>
    </div>

    <div class="setting_row">
      <div>
        <div class="setting_label">TorrentClaw API Key</div>
        <div class="setting_desc">
          未配置时只能浏览片源，无法获取磁力。保存在本机，可在 torrentclaw.com
          注册免费获取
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
</template>

<script setup>
import { computed, onMounted, onUnmounted, ref, watch } from "vue";
import { Message, Modal } from "@arco-design/web-vue";
import { useSettingStore } from "@renderer/stores/setting";

const PROXY_SOURCE_LABEL = {
  manual: "手动填写",
  env: "环境变量",
  "clash-api": "Clash API",
  system: "系统代理",
  "local-port": "本地端口",
};

const settingStore = useSettingStore();
const resettingSession = ref(false);
const redetecting = ref(false);
const socksProxyDraft = ref("");
const apiKeyDraft = ref("");
const proxyStatus = ref(null);

const proxyStatusText = computed(() => {
  const status = proxyStatus.value;
  if (!status) {
    return "尚未完成代理检测";
  }
  if (status.downloadMode === "socks") {
    return status.proxy
      ? `当前为手动代理 ${status.proxy}，下载也会走 SOCKS，可能连不上 DHT / 节点`
      : "当前为手动代理，下载也会走 SOCKS，可能连不上 DHT / 节点";
  }
  if (status.proxy) {
    const source = PROXY_SOURCE_LABEL[status.source] || status.source;
    return `已检测到 ${status.proxy}（${source}），已用于搜索/种子缓存，下载仍直连`;
  }
  return "未检测到代理，搜索将跟随系统代理；下载直连";
});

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

function onStopUploadWhenIdle(value) {
  settingStore.update({ stopUploadWhenIdle: Boolean(value) });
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

async function refreshProxyStatus() {
  proxyStatus.value = await settingStore.getProxyStatus();
}

async function onSocksProxy(value) {
  socksProxyDraft.value = String(value || "");
  try {
    await settingStore.update({ socksProxy: String(value || "").trim() });
    await refreshProxyStatus();
  } catch (error) {
    Message.error(error.message || "应用代理设置失败");
  }
}

async function onRedetect() {
  redetecting.value = true;
  try {
    const socksProxy = String(socksProxyDraft.value || "").trim();
    if (socksProxy !== (settingStore.settings.socksProxy || "")) {
      await settingStore.update({ socksProxy });
      proxyStatus.value = await settingStore.getProxyStatus();
    } else {
      proxyStatus.value = await settingStore.redetectProxy();
    }
    if (proxyStatus.value?.tunEnabled) {
      Message.warning(
        "已重启引擎，但 Clash TUN 仍开启，可能仍然连不上节点。请关闭 TUN 后再试",
      );
      return;
    }
    Message.success("已重新检测并重启下载引擎，任务将继续");
  } catch (error) {
    Message.error(error.message || "重新检测失败");
  } finally {
    redetecting.value = false;
  }
}

function onApiKey(value) {
  apiKeyDraft.value = String(value || "");
  settingStore.update({ torrentClawApiKey: String(value || "").trim() });
}

onMounted(() => {
  refreshProxyStatus().catch((error) => {
    console.error("读取代理检测状态失败", error);
  });
});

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
        await refreshProxyStatus();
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
</script>

<style scoped>
.setting_row_actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-shrink: 0;
}

.setting_number_input {
  width: 170px;
}

.setting_row_proxy {
  align-items: flex-start;
}

.setting_proxy_copy {
  min-width: 0;
}

.setting_proxy_actions {
  display: flex;
  flex-direction: column;
  align-items: stretch;
  gap: 8px;
  flex-shrink: 0;
  width: 280px;
}

.setting_proxy_input,
.setting_key_input {
  width: 280px;
}

.setting_proxy_status {
  margin-top: 8px;
  font-size: 12px;
  font-weight: 600;
  color: var(--ink-dark);
  line-height: 1.5;
}

.setting_proxy_tun_warn {
  margin-top: 6px;
  font-size: 12px;
  font-weight: 600;
  color: var(--ink-dark);
  background: var(--warn-bg);
  border: var(--border-ink-thin);
  padding: 8px 10px;
  line-height: 1.5;
}
</style>
