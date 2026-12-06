import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./app/**/*.{js,ts,jsx,tsx}', './components/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        brand: {
          50: '#FDF2F2',
          100: '#FDE8E8',
          200: '#F0CECE',
          600: '#9E1A20',
          DEFAULT: '#790F13',
          dark: '#5F0C0F',
          deep: '#3A090B',
          soft: '#FDF2F2',
          accent: '#9E1A20',
        },
        gold: {
          DEFAULT: '#C58B39',
          light: '#E8C589',
          ink: '#7E5111',
          soft: '#FCF6EC',
        },
        cream: {
          DEFAULT: '#F6F2EA',
          light: '#FCFAF5',
          dark: '#E8E0D5',
        },
        canvas: '#FCFAF5',
        ink: {
          primary: '#261B19',
          secondary: '#5C4E4B',
          muted: '#6A5D5A',
        },
      },
      fontFamily: {
        sans: ['var(--font-jakarta)', 'Plus Jakarta Sans', 'Arial', 'sans-serif'],
      },
      animation: {
        'float-slow': 'float 5s ease-in-out infinite',
        'float-medium': 'float 4s ease-in-out infinite reverse',
        'pulse-subtle': 'pulseGlow 2.5s infinite',
      },
      keyframes: {
        float: {
          '0%, 100%': { transform: 'translateY(0px)' },
          '50%': { transform: 'translateY(-10px)' },
        },
        pulseGlow: {
          '0%, 100%': { opacity: '1', transform: 'scale(1)' },
          '50%': { opacity: '0.85', transform: 'scale(1.03)' },
        },
      },
      boxShadow: {
        'phone-3d': '0 25px 50px -12px rgba(15, 0, 0, 0.45), 0 0 0 1px rgba(255, 255, 255, 0.1)',
        'card-soft': '0 8px 30px rgba(48, 42, 40, 0.08)',
        'button-primary': '0 8px 20px rgba(121, 15, 19, 0.25)',
      },
    },
  },
  plugins: [],
};

export default config;
