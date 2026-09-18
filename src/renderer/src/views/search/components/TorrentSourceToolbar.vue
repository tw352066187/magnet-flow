<template>
  <div class="source_toolbar">
    <div class="toolbar_rows">
      <div class="toolbar_group">
        <span class="toolbar_label">排序</span>
        <div class="toolbar_pills">
          <button
            v-for="opt in sortOptions"
            :key="opt.value"
            type="button"
            class="pill_btn"
            :class="{ is_active: sortBy === opt.value }"
            @click="sortBy = opt.value"
          >
            {{ opt.label }}
          </button>
        </div>
      </div>

      <div class="toolbar_group">
        <span class="toolbar_label">字幕</span>
        <div class="toolbar_pills">
          <button
            type="button"
            class="pill_btn"
            :class="{ is_active: !chineseFilter }"
            @click="chineseFilter = false"
          >
            全部
          </button>
          <button
            type="button"
            class="pill_btn"
            :class="{ is_active: chineseFilter }"
            @click="chineseFilter = true"
          >
            有中字
          </button>
        </div>
      </div>

      <div class="toolbar_group">
        <span class="toolbar_label">音轨</span>
        <div class="toolbar_pills">
          <button
            type="button"
            class="pill_btn"
            :class="{ is_active: audioLang !== 'zh' }"
            @click="audioLang = ''"
          >
            全部
          </button>
          <button
            type="button"
            class="pill_btn"
            :class="{ is_active: audioLang === 'zh' }"
            @click="audioLang = 'zh'"
          >
            中文音轨
          </button>
        </div>
      </div>

      <div class="toolbar_group">
        <span class="toolbar_label">核验</span>
        <div class="toolbar_pills">
          <button
            type="button"
            class="pill_btn"
            :class="{ is_active: !verifiedOnly }"
            @click="verifiedOnly = false"
          >
            全部
          </button>
          <button
            type="button"
            class="pill_btn"
            :class="{ is_active: verifiedOnly }"
            @click="verifiedOnly = true"
          >
            仅 TrueSpec
          </button>
        </div>
      </div>
    </div>

    <div class="toolbar_actions">
      <button
        type="button"
        class="remote_search_btn"
        :disabled="searching"
        @click="emit('search')"
      >
        <icon-loading v-if="searching" spin class="remote_search_icon" />
        <icon-search v-else class="remote_search_icon" />
        <span>{{ searching ? "检索中…" : "检索" }}</span>
      </button>
    </div>
  </div>
</template>

<script setup>
defineProps({
  searching: {
    type: Boolean,
    default: false,
  },
});

const emit = defineEmits(["search"]);

const sortBy = defineModel("sortBy", {
  type: String,
  default: "score",
});
const verifiedOnly = defineModel("verifiedOnly", {
  type: Boolean,
  default: false,
});
const audioLang = defineModel("audioLang", {
  type: String,
  default: "",
});
const chineseFilter = defineModel("chineseFilter", {
  type: Boolean,
  default: false,
});

const sortOptions = [
  { label: "综合", value: "score" },
  { label: "做种", value: "seeders" },
  { label: "体积", value: "size" },
];
</script>

<style scoped>
.source_toolbar {
  display: flex;
  flex-direction: row;
  align-items: center;
  gap: 12px;
  padding: 12px 14px 12px;
  border: var(--border-ink-thin);
  border-radius: var(--radius-md);
  background: var(--paper-warm);
}

.toolbar_rows {
  display: flex;
  flex: 1;
  flex-wrap: wrap;
  align-items: center;
  gap: 14px 18px;
  min-width: 0;
}

.toolbar_actions {
  flex-shrink: 0;
  margin-left: auto;
}

.remote_search_btn {
  height: 32px;
  padding: 0 14px;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  border: var(--border-ink-thick);
  border-radius: var(--radius-sm);
  background: var(--ink-black);
  color: #ffffff;
  font-size: 13px;
  font-weight: 800;
  letter-spacing: 0.04em;
  cursor: pointer;
  box-shadow: var(--shadow-comic-sm);
  white-space: nowrap;
  transition:
    border-color var(--transition-fast),
    box-shadow 180ms ease,
    background var(--transition-fast);
}

.remote_search_btn:hover:not(:disabled) {
  box-shadow: var(--shadow-comic-hover);
}

.remote_search_btn:active:not(:disabled) {
  box-shadow: var(--comic-btn-press-shadow);
}

.remote_search_btn:disabled {
  opacity: 0.7;
  cursor: not-allowed;
}

.remote_search_icon {
  font-size: 14px;
}

.toolbar_group {
  display: flex;
  align-items: center;
  gap: 8px;
}

.toolbar_label {
  font-size: 12px;
  font-weight: 800;
  color: var(--ink-medium);
  letter-spacing: 0.05em;
}

.toolbar_pills {
  display: flex;
  align-items: center;
  gap: 6px;
}

.pill_btn {
  height: 28px;
  padding: 0 10px;
  border-radius: var(--radius-sm);
  border: 1.5px solid var(--line-light);
  background: var(--paper-base);
  color: var(--ink-dark);
  font-size: 12px;
  font-weight: 700;
  cursor: pointer;
  transition:
    border-color var(--transition-fast),
    box-shadow 180ms ease,
    background var(--transition-fast),
    color var(--transition-fast);
}

.pill_btn:not(.is_active):hover {
  border-color: var(--ink-black);
  color: var(--ink-black);
  background: #ffffff;
}

.pill_btn.is_active,
.pill_btn.is_active:hover {
  background: var(--ink-black);
  color: #ffffff;
  border-color: var(--ink-black);
  font-weight: 800;
  box-shadow: 1.5px 1.5px 0 var(--shadow-color-subtle);
}
</style>
