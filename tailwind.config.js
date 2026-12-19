/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        limestone: {
          DEFAULT: '#F2F0E9',
          50: '#FAF9F6',
          100: '#F2F0E9',
          200: '#E5E2D9',
          300: '#D4CFC3',
          400: '#B8B1A3',
          500: '#8F887A',
          600: '#635E53',
        },
        carbon: {
          DEFAULT: '#20221F',
          950: '#121311',
          900: '#181A17',
          800: '#20221F',
          700: '#2F322E',
          600: '#454944',
          500: '#60655E',
        },
        ember: {
          DEFAULT: '#E65C28',
          hover: '#CC4E1F',
          muted: '#F8E3DA',
          dark: '#B84317',
        },
        paper: '#FAF9F6',
        forest: {
          DEFAULT: '#46644D',
          light: '#E3EAE5',
          dark: '#314836',
        },
        critical: {
          DEFAULT: '#B93832',
          light: '#F4DFDD',
          dark: '#8E2823',
        },
        ochre: {
          DEFAULT: '#B88428',
          light: '#F5EBD4',
        },
      },
      fontFamily: {
        display: ['"Barlow Condensed"', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        sans: ['Manrope Variable', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        mono: ['"IBM Plex Mono"', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      boxShadow: {
        editorial: '0 1px 0 rgba(32, 34, 31, 0.08)',
        panel: '0 12px 32px -12px rgba(32, 34, 31, 0.14)',
        drawer: '-12px 0 40px -12px rgba(32, 34, 31, 0.22)',
      },
    },
  },
  plugins: [],
};
