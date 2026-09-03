import { createRouter, createWebHashHistory } from 'vue-router'
import HomeView from '@renderer/views/HomeView.vue'
import PlayerView from '@renderer/views/PlayerView.vue'
import HistoryView from '@renderer/views/HistoryView.vue'
import SettingView from '@renderer/views/SettingView.vue'

const router = createRouter({
  history: createWebHashHistory(),
  routes: [
    { path: '/', name: 'home', component: HomeView },
    { path: '/player/:infoHash', name: 'player', component: PlayerView },
    { path: '/history', name: 'history', component: HistoryView },
    { path: '/settings', name: 'settings', component: SettingView },
  ],
})

export default router
