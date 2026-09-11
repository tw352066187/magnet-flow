<template>
  <header class="page_header search_view_header">
    <div class="header_titles">
      <h1 class="page_title">
        <icon-search class="page_title_icon" />
        <span>影视资源搜索</span>
      </h1>
      <p class="page_desc">
        聚合 30+ 国际索引站点与 TMDB 影视元数据，选定高分磁力源秒级起播。
      </p>
    </div>

    <div class="header_badge_box">
      <div class="engine_status_pill">
        <span class="status_ping_dot" />
        <span>TORRENTCLAW ONLINE</span>
      </div>
    </div>
  </header>
</template>

<style scoped>
.search_view_header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
}

.page_title_icon {
  color: var(--ink-black);
}

.header_badge_box {
  flex-shrink: 0;
}

.engine_status_pill {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 11px;
  font-weight: 800;
  letter-spacing: 0.06em;
  padding: 4px 10px;
  border-radius: 999px;
  background: #ffffff;
  border: var(--border-ink);
  box-shadow: var(--shadow-comic-xs);
  color: var(--ink-black);
}

.status_ping_dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: #10b981;
  box-shadow: 0 0 0 2px rgba(16, 185, 129, 0.2);
}
</style>
