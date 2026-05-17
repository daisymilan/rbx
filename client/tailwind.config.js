/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        accent: '#f97316',
        'accent-dark': '#ea580c',
        surface: '#0f172a',
        'surface-2': '#1e293b',
        'surface-3': '#334155',
      },
      fontFamily: {
        game: ['"Rajdhani"', '"Orbitron"', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'monospace'],
      },
      animation: {
        'hit-flash': 'hitFlash 0.15s ease-out',
        'kill-streak': 'killStreak 0.4s ease-out',
        'fade-in': 'fadeIn 0.3s ease-in',
        'slide-up': 'slideUp 0.2s ease-out',
        'shake': 'shake 0.3s ease-out',
      },
      keyframes: {
        hitFlash: {
          '0%':   { opacity: '1' },
          '50%':  { opacity: '0.6' },
          '100%': { opacity: '0' },
        },
        killStreak: {
          '0%':   { transform: 'scale(1.4)', opacity: '1' },
          '100%': { transform: 'scale(1)', opacity: '1' },
        },
        fadeIn: {
          from: { opacity: '0' },
          to:   { opacity: '1' },
        },
        slideUp: {
          from: { transform: 'translateY(10px)', opacity: '0' },
          to:   { transform: 'translateY(0)', opacity: '1' },
        },
        shake: {
          '0%, 100%': { transform: 'translateX(0)' },
          '20%':      { transform: 'translateX(-4px)' },
          '60%':      { transform: 'translateX(4px)' },
        },
      },
    },
  },
  plugins: [],
};
