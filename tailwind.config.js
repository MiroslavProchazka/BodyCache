/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        ink: '#0b0c11',
        surface: '#191b25',
        inset: '#2d3041',
        track: '#373a4f',
        divider: '#353848',
        accent: '#a6acff',
        success: '#8ce5c0',
        danger: '#ff929b',
        pr: '#ffbf63',
        down: '#ffa26b',
        soft: '#e1e3f0',
        muted: '#bcc0d3',
        faint: '#a4a9c1',
        // Older screens use the saturated pair with white foregrounds.
        neon: '#494fdf',
        brand: '#6259db',
      },
      spacing: { gutter: '1.375rem', touch: '3rem' },
      borderRadius: { control: '1rem' },
      fontFamily: {
        display: ['system-ui', 'sans-serif'],
        sans: ['system-ui', 'sans-serif'],
      },
      fontSize: {
        caption: ['0.75rem', { lineHeight: '1rem' }],
        control: ['0.9375rem', { lineHeight: '1.25rem' }],
      },
      boxShadow: {
        toast: '0 12px 30px -8px rgba(0,0,0,.4)',
        pill: '0 12px 30px -10px rgba(73,79,223,.5)',
      },
    },
  },
  plugins: [],
}
