<template>
  <div class="browse_bar">
    <div class="browse_row">
      <span class="browse_label">发现</span>
      <div class="browse_pills">
        <button
          type="button"
          class="pill_btn"
          :class="{ is_active: searchStore.mode === 'popular' }"
          @click="searchStore.selectPopular()"
        >
          热门
        </button>
        <button
          type="button"
          class="pill_btn"
          :class="{ is_active: searchStore.mode === 'recent' }"
          @click="searchStore.selectRecent()"
        >
          最新
        </button>
        <button
          type="button"
          class="pill_btn"
          :class="{
            is_active:
              searchStore.mode === 'collections' ||
              searchStore.mode === 'collection',
          }"
          @click="searchStore.selectCollections()"
        >
          合集
        </button>
      </div>
    </div>
    <div class="browse_row">
      <span class="browse_label">题材</span>
      <div class="browse_pills">
        <button
          type="button"
          class="pill_btn"
          :class="{ is_active: searchStore.mode !== 'genre' }"
          @click="searchStore.selectGenre('')"
        >
          全部
        </button>
        <button
          v-for="item in GENRE_OPTIONS"
          :key="item.value"
          type="button"
          class="pill_btn"
          :class="{
            is_active:
              searchStore.mode === 'genre' && searchStore.genre === item.value,
          }"
          @click="searchStore.selectGenre(item.value)"
        >
          {{ item.label }}
        </button>
      </div>
    </div>
    <div class="browse_row">
      <span class="browse_label">榜单</span>
      <div class="browse_pills">
        <button
          v-for="item in CHART_SERVICES"
          :key="item.value"
          type="button"
          class="pill_btn"
          :class="{
            is_active:
              searchStore.mode === 'chart' &&
              searchStore.chartService === item.value,
          }"
          @click="searchStore.selectChart(item.value)"
        >
          {{ item.label }}
        </button>
      </div>
    </div>

    <div v-if="searchStore.mode === 'chart'" class="browse_row">
      <span class="browse_label">国家</span>
      <div class="browse_pills">
        <button
          v-for="item in CHART_COUNTRIES"
          :key="item.value"
          type="button"
          class="pill_btn"
          :class="{ is_active: searchStore.chartCountry === item.value }"
          @click="searchStore.selectCountry(item.value)"
        >
          {{ item.label }}
        </button>
      </div>
    </div>
  </div>
</template>

<script setup>
import { useSearchStore } from "@renderer/stores/search";
import {
  CHART_COUNTRIES,
  CHART_SERVICES,
  GENRE_OPTIONS,
} from "./helpers/browseOptions";

const searchStore = useSearchStore();
</script>

<style scoped>
.browse_bar {
  display: flex;
  flex-direction: column;
  gap: 10px;
  margin: -6px 0 18px;
  padding: 12px 14px;
  border: var(--border-ink-thin);
  border-radius: var(--radius-md);
  background: var(--paper-warm);
}

.browse_row {
  display: flex;
  align-items: flex-start;
  gap: 10px;
}

.browse_label {
  flex-shrink: 0;
  width: 32px;
  padding-top: 5px;
  font-size: 12px;
  font-weight: 800;
  color: var(--ink-medium);
  letter-spacing: 0.05em;
}

.browse_pills {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  min-width: 0;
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

.pill_btn:hover {
  border-color: var(--ink-black);
  color: var(--ink-black);
  background: #ffffff;
}

.pill_btn.is_active {
  background: var(--ink-black);
  color: #ffffff;
  border-color: var(--ink-black);
  font-weight: 800;
  box-shadow: 1.5px 1.5px 0 var(--shadow-color-subtle);
}
</style>
