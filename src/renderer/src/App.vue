<template>
  <div :class="['page_shell', { page_shell_popup: isPlayerPopup }]">
    <StartupSplash v-if="!isPlayerPopup" />
    <aside v-if="!isPlayerPopup" class="side_nav">
      <div class="side_top">
        <div class="brand" @mouseenter="onBrandHover">
          <div ref="brandMarkRef" class="brand_mark">
            <span class="brand_mark_char">M</span>
          </div>
          <div>
            <div class="brand_name">MagnetFlow</div>
            <div class="brand_sub">1930s 边下边播</div>
          </div>
        </div>

        <nav class="nav_list">
          <router-link class="nav_item" to="/">
            <icon-play-arrow :style="{ fontSize: '18px' }" />
            <span>播放任务</span>
          </router-link>
          <router-link class="nav_item" to="/search">
            <icon-search :style="{ fontSize: '18px' }" />
            <span>资源搜索</span>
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

      <!-- 侧边栏底部实时速率与状态卡片（老式机械仪表盒） -->
      <div class="side_footer">
        <div class="side_speed_grid">
          <div
            class="side_speed_card"
            :class="{ is_active: totalDownloadSpeed > 0 }"
          >
            <div class="side_speed_label">
              <icon-arrow-fall class="speed_icon dl" />
              <span>下载</span>
            </div>
            <div class="side_speed_val">
              {{ formatSpeed(totalDownloadSpeed) }}
            </div>
          </div>

          <div
            class="side_speed_card"
            :class="{ is_active: totalUploadSpeed > 0 }"
          >
            <div class="side_speed_label">
              <icon-arrow-rise class="speed_icon ul" />
              <span>上传</span>
            </div>
            <div class="side_speed_val">
              {{ formatSpeed(totalUploadSpeed) }}
            </div>
          </div>
        </div>

        <div class="side_tasks_bar">
          <div class="side_tasks_label">
            <span
              class="status_dot"
              :class="activeTasksCount > 0 ? 'is_downloading' : 'is_paused'"
            />
            <span>活动任务</span>
          </div>
          <div class="side_tasks_val">
            <span class="active_num">{{ activeTasksCount }}</span>
            <span class="total_num"> / {{ torrentStore.tasks.length }}</span>
          </div>
        </div>
      </div>
    </aside>

    <main :class="['page_main', { page_main_popup: isPlayerPopup }]">
      <div ref="filmFlashRef" class="film_flash" aria-hidden="true" />
      <router-view v-slot="{ Component }">
        <keep-alive include="SearchView">
          <component :is="Component" />
        </keep-alive>
      </router-view>
    </main>

    <FilePickModal
      v-if="!isPlayerPopup"
      :task="pickTask"
      :confirming="confirmingPick"
      @confirm="onConfirmPick"
      @cancel="onCancelPick"
    />
  </div>
</template>

<script setup>
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from "vue";
import { useRoute } from "vue-router";
import { Message } from "@arco-design/web-vue";
import { useTorrentStore } from "@renderer/stores/torrent";
import { useSettingStore } from "@renderer/stores/setting";
import { useFavoriteStore } from "@renderer/stores/favorite";
import { formatSpeed } from "@renderer/utils/format";
import FilePickModal from "@renderer/components/FilePickModal.vue";
import StartupSplash from "@renderer/components/StartupSplash.vue";
import { openPlayer } from "@renderer/utils/player";
import {
  gsap,
  paperDrop,
  playFilmFlash,
  prefersReducedMotion,
  stampIn,
  wobble,
} from "@renderer/utils/motion";

const route = useRoute();
const torrentStore = useTorrentStore();
const settingStore = useSettingStore();
const favoriteStore = useFavoriteStore();
const confirmingPick = ref(false);
const filmFlashRef = ref(null);
const brandMarkRef = ref(null);
let stopListen = null;
let stopHistoryListen = null;

function onBrandHover() {
  wobble(brandMarkRef.value);
}

const pickTask = computed(
  () => torrentStore.tasks.find((task) => task.needsFilePick) || null,
);

const isPlayerPopup = computed(
  () => route.name === "player" && route.query.popup === "1",
);

const totalDownloadSpeed = computed(() => {
  return torrentStore.tasks.reduce(
    (sum, task) => sum + (task.downloadSpeed || 0),
    0,
  );
});

const totalUploadSpeed = computed(() => {
  return torrentStore.tasks.reduce(
    (sum, task) => sum + (task.uploadSpeed || 0),
    0,
  );
});

const activeTasksCount = computed(() => {
  return torrentStore.tasks.filter((task) => task.status === "downloading")
    .length;
});

watch(
  () =>
    torrentStore.tasks.map(
      (task) => `${task.infoHash}:${task.ready}:${task.needsFilePick}`,
    ),
  async () => {
    for (const task of torrentStore.tasks) {
      if (task.needsFilePick || task.status === "metadata" || !task.ready) {
        continue;
      }
      const pending = torrentStore.takePlayAfterPick(task.infoHash);
      if (!pending) {
        continue;
      }
      try {
        const index = pending.fileIndex;
        if (
          Number.isFinite(index) &&
          index >= 0 &&
          index !== task.selectedFileIndex
        ) {
          await torrentStore.selectFile(task.infoHash, index);
        }
        await openPlayer(
          task,
          Number.isFinite(index) && index >= 0 ? index : undefined,
        );
      } catch (error) {
        Message.error(error.message || "无法打开播放窗口");
      }
    }
  },
);

async function onConfirmPick(indexes) {
  const task = pickTask.value;
  if (!task) {
    return;
  }
  confirmingPick.value = true;
  try {
    await torrentStore.confirmFiles(task.infoHash, indexes);
  } catch (error) {
    Message.error(error.message || "确认下载文件失败");
  } finally {
    confirmingPick.value = false;
  }
}

async function onCancelPick() {
  const task = pickTask.value;
  if (!task) {
    return;
  }
  torrentStore.takePlayAfterPick(task.infoHash);
  try {
    await torrentStore.cancelFilePick(task.infoHash);
  } catch (error) {
    Message.error(error.message || "取消任务失败");
  }
}

watch(
  () => route.name,
  async (name, prev) => {
    if (!prev || name === prev || isPlayerPopup.value) {
      return;
    }
    playFilmFlash(filmFlashRef.value);
    if (!prefersReducedMotion()) {
      await nextTick();
      const mainView = document.querySelector(".page_main .page_view");
      if (mainView) {
        // 整页缩放送独立合成层播，播完即清，避免逐帧重绘整页
        gsap.set(mainView, { willChange: "transform,opacity" });
        gsap.fromTo(
          mainView,
          {
            opacity: 0,
            y: 28,
            scaleX: 0.96,
            scaleY: 1.04,
          },
          {
            opacity: 1,
            y: 0,
            scaleX: 1,
            scaleY: 1,
            duration: 0.45,
            ease: "rubberJelly",
            clearProps: "transform,will-change",
          },
        );
      }
    }
  },
);

onMounted(async () => {
  await nextTick();
  gsap.delayedCall(1.2, () => {
    stampIn(document.querySelector(".brand_mark"));
    paperDrop(document.querySelectorAll(".nav_item"), {
      stagger: 0.05,
      delay: 0.04,
    });
  });
  await settingStore.load();
  await favoriteStore.load();
  await torrentStore.refresh();
  stopListen = window.magnetAPI.onTaskUpdate((tasks) => {
    torrentStore.setTasks(tasks);
  });
  stopHistoryListen = window.magnetAPI.onHistoryUpdate((history) => {
    settingStore.setHistory(history);
  });
});

onUnmounted(() => {
  stopListen?.();
  stopHistoryListen?.();
});
</script>

<style scoped>
.page_shell {
  display: flex;
  height: 100%;
  background-color: var(--paper-base);
  background-image: radial-gradient(
    rgba(37, 40, 48, 0.04) 1px,
    transparent 1px
  );
  background-size: 16px 16px;
  color: var(--text);
}

.page_shell_popup {
  background: #000000;
}

.page_main {
  flex: 1;
  min-width: 0;
  min-height: 0;
  overflow: hidden;
  padding: 0;
  display: flex;
  flex-direction: column;
  position: relative;
}

.film_flash {
  position: absolute;
  inset: 0;
  z-index: 6;
  background: #ffffff;
  opacity: 0;
  pointer-events: none;
}

.page_main_popup {
  padding: 0;
  overflow: hidden;
}

.side_nav {
  width: 240px;
  padding: 22px 16px 18px;
  border-right: var(--border-ink-thick);
  background: var(--paper-warm);
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  gap: 18px;
  z-index: 10;
  box-sizing: border-box;
}

.side_top {
  display: flex;
  flex-direction: column;
  gap: 20px;
}

.brand {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 4px 6px 14px;
  border-bottom: var(--border-ink);
}

.brand_mark {
  width: 40px;
  height: 40px;
  border-radius: var(--radius-md);
  background: var(--ink-black);
  color: #ffffff;
  display: grid;
  place-items: center;
  font-size: 21px;
  font-weight: 900;
  border: 1.5px solid var(--ink-black);
  box-shadow: var(--shadow-comic-sm);
  flex-shrink: 0;
  letter-spacing: -0.05em;
  transform: rotate(-3deg);
  transform-origin: 50% 100%;
  transition: transform var(--transition-normal);
}

.brand:hover .brand_mark {
  transform: rotate(0deg);
}

.brand_mark_char {
  display: inline-block;
  font-family: "Arial Black", Impact, sans-serif;
  text-shadow: 1px 1px 0 #ffffff;
  color: var(--ink-black);
}

.brand_name {
  font-size: 18px;
  font-weight: 900;
  letter-spacing: 0.02em;
  color: var(--ink-black);
  line-height: 1.15;
  text-transform: uppercase;
}

.brand_sub {
  font-size: 12px;
  color: var(--ink-medium);
  margin-top: 3px;
  font-weight: 600;
  letter-spacing: 0.04em;
}

.nav_list {
  display: flex;
  flex-direction: column;
  gap: 8px;
  flex: 1;
}

.nav_item {
  height: 42px;
  border-radius: var(--radius-md);
  padding: 0 14px;
  display: flex;
  align-items: center;
  gap: 12px;
  color: var(--ink-dark);
  text-decoration: none;
  font-size: 14px;
  font-weight: 700;
  background: transparent;
  border: 1.5px solid transparent;
  box-shadow: none;
  transition:
    box-shadow var(--anim-pop-duration) var(--ease-pop),
    background var(--transition-fast),
    border-color var(--transition-fast),
    color var(--transition-fast),
    transform var(--anim-pop-duration) var(--ease-pop);
  position: relative;
}

.nav_item:hover {
  background: #ffffff;
  border: var(--border-ink);
  color: var(--ink-black);
  box-shadow: var(--shadow-comic-sm);
}

.nav_item.router-link-active {
  background: var(--ink-black);
  color: #ffffff;
  border: var(--border-ink);
  box-shadow: var(--shadow-comic-sm);
}

.nav_item.router-link-active:hover {
  box-shadow: var(--shadow-comic);
}

.nav_item.router-link-active:active,
.nav_item:active {
  box-shadow: var(--comic-btn-press-shadow);
}

.side_footer {
  padding: 12px;
  background: #ffffff;
  border: var(--border-ink);
  border-radius: var(--radius-lg);
  display: flex;
  flex-direction: column;
  gap: 9px;
  box-shadow: var(--shadow-comic-sm);
}

.side_speed_grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
  width: 100%;
}

.side_speed_card {
  display: flex;
  flex-direction: column;
  gap: 3px;
  padding: 7px 8px;
  background: var(--paper-warm);
  border: var(--border-ink-thin);
  border-radius: var(--radius-sm);
  box-sizing: border-box;
  min-width: 0;
  transition:
    background var(--transition-fast),
    border-color var(--transition-fast),
    box-shadow var(--transition-fast);
}

.side_speed_card.is_active {
  background: #ffffff;
  border-color: var(--ink-black);
  box-shadow: var(--shadow-comic-xs);
}

.side_speed_label {
  display: flex;
  align-items: center;
  gap: 4px;
  font-size: 11px;
  font-weight: 700;
  color: var(--ink-medium);
  line-height: 1;
}

.speed_icon {
  font-size: 12px;
}

.speed_icon.dl,
.speed_icon.ul {
  color: var(--ink-black);
}

.side_speed_val {
  font-size: 12px;
  font-weight: 800;
  color: var(--ink-black);
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  letter-spacing: -0.02em;
}

.side_tasks_bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 6px 10px;
  background: var(--paper-elevated);
  border: var(--border-ink-thin);
  border-radius: var(--radius-sm);
  font-size: 12px;
  font-weight: 700;
  color: var(--ink-dark);
}

.side_tasks_label {
  display: flex;
  align-items: center;
  gap: 6px;
}

.side_tasks_val {
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

.side_tasks_val .active_num {
  font-weight: 800;
  color: var(--ink-black);
}

.side_tasks_val .total_num {
  color: var(--ink-medium);
}

@media (prefers-reduced-motion: reduce) {
  .nav_item:hover,
  .nav_item.router-link-active:hover,
  .nav_item:active,
  .nav_item.router-link-active:active {
    transform: none;
  }
}
</style>
