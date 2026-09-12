<template>
  <a-drawer
    v-model:visible="visible"
    width="100%"
    unmount-on-close
    :footer="false"
    :popup-container="popupContainer"
    :body-style="{ zIndex: 4000 }"
    class="vintage_torrent_drawer vintage_fullscreen_drawer"
  >
    <template #title>
      <div class="tc_drawer_topbar">
        <div class="topbar_left">
          <icon-film class="topbar_icon" />
          <span class="topbar_brand">影视磁力档案卷宗</span>
          <span class="topbar_tag">TORRENTCLAW SYNC</span>
        </div>

        <div v-if="item" class="topbar_center">
          <span class="topbar_type_badge" :class="item.contentType">
            {{ item.contentType === "show" ? "连续剧" : "电影长片" }}
          </span>
          <span class="topbar_film_title" :title="item.title">{{
            item.title
          }}</span>
          <span v-if="item.year" class="topbar_film_year"
            >({{ item.year }})</span
          >
        </div>

        <div class="topbar_right">
          <span class="topbar_esc_hint">按 ESC 关闭</span>
        </div>
      </div>
    </template>

    <div v-if="item" class="tc_drawer_viewport">
      <DrawerHero
        :item="item"
        :season-count="isShowBrowse ? seasonList.length : 0"
        :missing-magnets="missingMagnets"
        :chinese-filter-on="onlyChineseSubtitle"
        @toggle-chinese-filter="toggleChineseFilter"
      />

      <main class="tc_container tc_main_section">
        <template v-if="isShowBrowse">
          <SeasonCarousel
            :seasons="seasonList"
            :selected-season="selectedSeason"
            :fallback-poster="item.posterUrl"
            @select="onSelectSeason"
          />

          <SeasonPackPanel
            :selected-season="selectedSeason"
            :open="packOpen"
            :loading="packLoading"
            :torrents="displayedPackTorrents"
            :chinese-filter-on="onlyChineseSubtitle"
            :raw-count="packTorrents.length"
            @toggle="toggleSeasonPacks"
          />

          <div class="episodes_list_section">
            <div class="episodes_section_head">
              <div class="section_head_left">
                <span class="section_title_indicator" />
                <h3 class="section_head_title">
                  分集资源档案 (第
                  {{ selectedSeason === 0 ? "特别篇" : selectedSeason }} 季 · 共
                  {{ episodeList.length }} 集)
                </h3>
              </div>
              <span class="section_head_tip"
                >点击分集直接展开该集可用磁力源</span
              >
            </div>

            <div v-if="loading" class="sources_loading_state">
              <icon-sync spin class="loading_spin_icon" />
              <div class="loading_text">正在载入分集目录与磁力档案…</div>
            </div>

            <div v-else class="episodes_cards_flow">
              <EpisodeCard
                v-for="episode in episodeList"
                :key="episode.episode"
                :episode="episode"
                :open="expandedEpisode === episode.episode"
                :loading="
                  expandedEpisode === episode.episode && episodeLoading
                "
                :torrents="
                  expandedEpisode === episode.episode
                    ? displayedEpisodeTorrents
                    : []
                "
                :chinese-filter-on="onlyChineseSubtitle"
                :raw-count="
                  expandedEpisode === episode.episode
                    ? episodeTorrents.length
                    : 0
                "
                @toggle="toggleEpisode(episode.episode)"
              />
            </div>
          </div>
        </template>

        <template v-else>
          <div class="movie_section_head">
            <div class="section_head_left">
              <span class="section_title_indicator" />
              <h3 class="section_head_title">可用磁力源档案</h3>
              <span v-if="displayedMovieTorrents.length" class="section_count_badge">
                共 {{ displayedMovieTorrents.length }} 条资源
              </span>
              <span
                v-else-if="onlyChineseSubtitle && allMovieTorrents.length"
                class="section_count_badge filter_empty_badge"
              >
                中字 0 / {{ allMovieTorrents.length }}
              </span>
            </div>
            <span class="section_head_tip"
              >按画质评分、编码格式与做种健康度综合排序</span
            >
          </div>

          <div v-if="loading" class="sources_loading_state">
            <icon-sync spin class="loading_spin_icon" />
            <div class="loading_text">正在检索最佳磁力资源…</div>
          </div>

          <div v-else-if="!allMovieTorrents.length" class="sources_empty_box">
            <div class="empty_tape_sm">NO SEEDS / 暂无资源</div>
            <icon-cloud-download class="empty_sources_icon" />
            <div class="empty_sources_title">暂未检索到该影片的可用磁力</div>
            <div class="empty_sources_desc">
              建议稍后重试，或尝试搜索影片的原名 / 英文别名以获取更多发布组源。
            </div>
          </div>

          <div
            v-else-if="!displayedMovieTorrents.length"
            class="sources_empty_box"
          >
            <div class="empty_tape_sm">NO ZH SUB / 无中字</div>
            <icon-cloud-download class="empty_sources_icon" />
            <div class="empty_sources_title">当前筛选下没有中文字幕资源</div>
            <div class="empty_sources_desc">
              再点一次左上角海报印章，可关闭「有中文」筛选查看全部磁力。
            </div>
          </div>

          <ul v-else class="torrents_flow_list">
            <TorrentSourceCard
              v-for="(torrent, idx) in displayedMovieTorrents"
              :key="torrent.infoHash || idx"
              :torrent="torrent"
            />
          </ul>
        </template>
      </main>
    </div>
  </a-drawer>
</template>
