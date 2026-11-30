import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ['var(--font-sans)', 'system-ui', 'sans-serif'],
        latin: ['var(--font-latin)', 'var(--font-sans)', 'system-ui', 'sans-serif'],
      },
      colors: {
        // LAVAN brand palette, shared with lavan.pl
        lavan: {
          navy: '#1B2B4B',
          navy2: '#14213A',
          navy3: '#2C3D5E',
          gold: '#B8975A',
          goldL: '#D8BE86',
          goldD: '#7A5F2E',
          ivory: '#F6F2EA',
          line: '#E6E2D8',
          muted: '#4A5468',
          mist: '#C9CFDA',
          sand: '#EDE6D6',
          sand2: '#F3EEE4',
        },
        primary: {
          DEFAULT: '#ef4444', // red-500
          50: '#fef2f2',
          100: '#fee2e2',
          200: '#fecaca',
          300: '#fca5a5',
          400: '#f87171',
          500: '#ef4444',
          600: '#dc2626',
          700: '#b91c1c',
          800: '#991b1b',
          900: '#7f1d1d',
        },
        secondary: {
          DEFAULT: '#22c55e', // green-500
          50: '#f0fdf4',
          100: '#dcfce7',
          200: '#bbf7d0',
          300: '#86efac',
          400: '#4ade80',
          500: '#22c55e',
          600: '#16a34a',
          700: '#15803d',
          800: '#166534',
          900: '#14532d',
        },
        dark: {
          DEFAULT: '#1f2937', // gray-800
          50: '#f9fafb',
          100: '#f3f4f6',
          200: '#e5e7eb',
          300: '#d1d5db',
          400: '#9ca3af',
          500: '#6b7280',
          600: '#4b5563',
          700: '#374151',
          800: '#1f2937',
          900: '#111827',
        },
      },
      backgroundImage: {
        'texture': "url('/textures/background.jpg')",
      },
      animation: {
        'border-gradient': 'border-gradient 3s ease infinite',
      },
      keyframes: {
        'border-gradient': {
          '0%, 100%': { borderColor: '#ef4444' },
          '50%': { borderColor: '#22c55e' },
        },
      },
    },
  },
  plugins: [],
};

export default config;
