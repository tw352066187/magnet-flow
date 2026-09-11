import { createRouter, createWebHashHistory } from 'vue-router'
import HomeView from '@renderer/views/home/index.vue'
import SearchView from '@renderer/views/search/index.vue'
import PlayerView from '@renderer/views/player/index.vue'
import HistoryView from '@renderer/views/history/index.vue'
import SettingView from '@renderer/views/setting/index.vue'

const router = createRouter({
  history: createWebHashHistory(),
  routes: [
    { path: '/', name: 'home', component: HomeView },
    { path: '/search', name: 'search', component: SearchView },
    { path: '/player/:infoHash', name: 'player', component: PlayerView },
    { path: '/history', name: 'history', component: HistoryView },
    { path: '/settings', name: 'settings', component: SettingView },
  ],
})

// 主窗口内若误导航到播放页，改为打开独立播放窗
router.beforeEach((to, _from, next) => {
  if (to.name === 'player' && to.query.popup !== '1') {
    window.magnetAPI?.openPlayerWindow(
      to.params.infoHash,
      Number(to.query.file) || 0,
    )
    next(false)
    return
  }
  next()
})

export default router
