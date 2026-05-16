import { createApp } from 'vue'
import { createPinia } from 'pinia'
import App from './App.vue'
import router from './router'
import './style.css'

console.log('[DEBUG] main.js starting...')

window.addEventListener('error', (e) => {
  console.error('[JS ERROR]', e.error)
})

const app = createApp(App)

app.config.errorHandler = (err, vm, info) => {
  console.error('[Vue ERROR]', err, 'info:', info)
}

app.use(createPinia())
app.use(router)
app.mount('#app')
console.log('[DEBUG] App mounted')
