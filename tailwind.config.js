/** @type {import('tailwindcss').Config} */
export default {
  content: ['./src/panel/**/*.{html,js,ts,jsx,tsx}', './index.html'],
  theme: {
    extend: {
      colors: {
        canvas: 'rgb(var(--rt-canvas) / <alpha-value>)',
        surface: 'rgb(var(--rt-surface) / <alpha-value>)',
        raised: 'rgb(var(--rt-raised) / <alpha-value>)',
        hover: 'rgb(var(--rt-hover) / <alpha-value>)',
        line: 'rgb(var(--rt-line) / <alpha-value>)',
        ink: 'rgb(var(--rt-ink) / <alpha-value>)',
        dim: 'rgb(var(--rt-ink-2) / <alpha-value>)',
        faint: 'rgb(var(--rt-ink-3) / <alpha-value>)',
        accent: 'rgb(var(--rt-accent) / <alpha-value>)',
        accentb: 'rgb(var(--rt-accent-bright) / <alpha-value>)',
        good: 'rgb(var(--rt-success) / <alpha-value>)',
        warn: 'rgb(var(--rt-warning) / <alpha-value>)',
        danger: 'rgb(var(--rt-danger) / <alpha-value>)',
        info: 'rgb(var(--rt-info) / <alpha-value>)',
      },
      fontFamily: {
        sans: ['Inter', '-apple-system', 'BlinkMacSystemFont', 'Segoe UI', 'Roboto', 'sans-serif'],
        display: ['Outfit', 'Inter', '-apple-system', 'BlinkMacSystemFont', 'Segoe UI', 'sans-serif'],
        mono: ['JetBrains Mono', 'SFMono-Regular', 'Menlo', 'Consolas', 'monospace'],
      },
      borderRadius: {
        card: '9px',
        control: '7px',
        chip: '5px',
      },
      boxShadow: {
        bevel: 'inset 0 1px 0 0 rgba(255, 255, 255, 0.035)',
        popover: '0 18px 48px -12px rgba(0, 0, 0, 0.82), 0 0 0 1px rgba(255, 255, 255, 0.055)',
        glow: '0 0 0 3px rgb(var(--rt-accent) / 0.12)',
      },
      transitionTimingFunction: {
        smooth: 'cubic-bezier(0.22, 1, 0.36, 1)',
      },
    },
  },
  plugins: [],
};
