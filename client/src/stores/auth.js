import { defineStore } from 'pinia'
import { ref, computed } from 'vue'

const SERVER_URL = import.meta.env.VITE_SERVER_URL || ''

export const useAuthStore = defineStore('auth', () => {
  const token = ref(localStorage.getItem('token') || '')
  const user = ref(JSON.parse(localStorage.getItem('user') || 'null'))
  const isLoggedIn = computed(() => !!token.value && !!user.value)

  async function register(username, password) {
    const res = await fetch(`${SERVER_URL}/api/register`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password })
    })
    const data = await res.json()
    if (data.error) throw new Error(data.error)
    _setAuth(data)
    return data
  }

  async function login(username, password) {
    const res = await fetch(`${SERVER_URL}/api/login`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password })
    })
    const data = await res.json()
    if (data.error) throw new Error(data.error)
    _setAuth(data)
    return data
  }

  function _setAuth(data) {
    token.value = data.token
    user.value = data.user
    localStorage.setItem('token', data.token)
    localStorage.setItem('user', JSON.stringify(data.user))
  }

  function logout() {
    token.value = ''
    user.value = null
    localStorage.removeItem('token')
    localStorage.removeItem('user')
  }

  return { token, user, isLoggedIn, register, login, logout }
})
