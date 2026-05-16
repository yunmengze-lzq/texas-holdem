import { createRouter, createWebHistory } from 'vue-router'
import AuthView from '@/views/AuthView.vue'
import LobbyView from '@/views/LobbyView.vue'
import GameView from '@/views/GameView.vue'
import { useAuthStore } from '@/stores/auth'

const routes = [
  { path: '/', component: AuthView },
  { path: '/lobby', component: LobbyView, meta: { requiresAuth: true } },
  { path: '/game', component: GameView, meta: { requiresAuth: true } }
]

const router = createRouter({
  history: createWebHistory('/poke'),
  routes
})

router.beforeEach((to, _, next) => {
  if (to.meta.requiresAuth) {
    const auth = useAuthStore()
    if (!auth.isLoggedIn) return next('/')
  }
  next()
})

export default router
