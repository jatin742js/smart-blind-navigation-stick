/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: { guide: { deep: '#0b2a39', teal: '#27847e', mint: '#7ed9c6' } },
      fontFamily: { sans: ['DM Sans', 'ui-sans-serif', 'system-ui'], display: ['Fraunces', 'Georgia', 'serif'] }
    }
  },
  plugins: []
};
