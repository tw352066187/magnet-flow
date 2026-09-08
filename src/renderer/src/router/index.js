import { createRouter, createWebHashHistory } from 'vue-router'
import HomeView from '@renderer/views/HomeView.vue'
import SearchView from '@renderer/views/SearchView.vue'
import PlayerView from '@renderer/views/PlayerView.vue'
import HistoryView from '@renderer/views/HistoryView.vue'
import SettingView from '@renderer/views/SettingView.vue'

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
