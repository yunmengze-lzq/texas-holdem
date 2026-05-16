/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{vue,js}'],
  theme: {
    extend: {
      colors: {
        felt: { DEFAULT: '#1a5c38', dark: '#0f3d25', light: '#236b44' },
        card: '#faf8f0',
        gold: { DEFAULT: '#d4af37', light: '#f0d060' }
      },
      fontFamily: { display: ['"Playfair Display"', 'serif'] }
    }
  },
  plugins: []
}
