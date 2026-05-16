<template>
  <div class="auth-bg">
    <div class="auth-card">
      <div class="auth-logo">🃏</div>
      <h1 class="auth-title">德州扑克</h1>
      <p class="auth-sub">Texas Hold'em Online</p>

      <div class="tab-group">
        <button :class="['tab', mode==='login' && 'tab-active']" @click="mode='login'">登录</button>
        <button :class="['tab', mode==='register' && 'tab-active']" @click="mode='register'">注册</button>
      </div>

      <form @submit.prevent="submit" class="auth-form">
        <input v-model="username" type="text" placeholder="用户名 (2-16位)" class="auth-input" required minlength="2" maxlength="16" />
        <input v-model="password" type="password" placeholder="密码" class="auth-input" required minlength="4" />
        <button type="submit" :disabled="loading" class="auth-btn">
          {{ loading ? '请稍候...' : (mode === 'login' ? '登录' : '注册') }}
        </button>
      </form>

      <div v-if="error" class="auth-error">{{ error }}</div>

      <p class="auth-hint">
        {{ mode === 'login' ? '还没有账号？' : '已有账号？' }}
        <button @click="mode = mode === 'login' ? 'register' : 'login'" class="text-yellow-400 underline">
          {{ mode === 'login' ? '立即注册' : '去登录' }}
        </button>
      </p>
    </div>
  </div>
</template>

<script setup>
import { ref } from 'vue'
import { useRouter } from 'vue-router'
import { useAuthStore } from '@/stores/auth'

const router = useRouter()
const authStore = useAuthStore()
const mode = ref('login')
const username = ref('')
const password = ref('')
const loading = ref(false)
const error = ref('')

async function submit() {
  loading.value = true
  error.value = ''
  try {
    if (mode.value === 'login') await authStore.login(username.value, password.value)
    else await authStore.register(username.value, password.value)
    router.push('/lobby')
  } catch (e) {
    error.value = e.message
  } finally {
    loading.value = false
  }
}
</script>

<style scoped>
.auth-bg {
  @apply min-h-screen bg-gray-900 flex items-center justify-center;
  background: radial-gradient(ellipse at center, #1a3a2a 0%, #0d1f16 100%);
}
.auth-card {
  @apply bg-gray-800/90 backdrop-blur border border-gray-600 rounded-3xl p-8 w-full max-w-sm flex flex-col items-center shadow-2xl;
}
.auth-logo { @apply text-6xl mb-2; }
.auth-title { @apply text-3xl font-bold text-yellow-300 font-display; }
.auth-sub { @apply text-gray-400 text-sm mb-6; }
.tab-group { @apply flex gap-1 bg-gray-700 rounded-xl p-1 mb-5 w-full; }
.tab { @apply flex-1 py-2 rounded-lg text-sm font-semibold text-gray-400 transition-all; }
.tab-active { @apply bg-gray-600 text-white shadow; }
.auth-form { @apply flex flex-col gap-3 w-full; }
.auth-input {
  @apply bg-gray-700 border border-gray-600 text-white rounded-xl px-4 py-3 w-full focus:outline-none focus:border-yellow-400 placeholder-gray-500;
}
.auth-btn {
  @apply bg-yellow-500 hover:bg-yellow-400 text-black font-bold py-3 rounded-xl transition-all active:scale-95 disabled:opacity-50 w-full text-base;
}
.auth-error { @apply mt-3 text-red-400 text-sm text-center; }
.auth-hint { @apply mt-4 text-gray-500 text-xs; }
</style>
