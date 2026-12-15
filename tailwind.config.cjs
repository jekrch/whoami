/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    "./index.html",
    "./src/**/*.{vue,js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      // Tighter corners than Tailwind's defaults: boxier, closer to a terminal.
      borderRadius: {
        md: '4px',
        lg: '6px',
        xl: '8px',
        '2xl': '10px',
      },
      fontFamily: {
        sans: ['Geist', 'system-ui', 'sans-serif'],
        mono: ['"Geist Mono"', 'ui-monospace', 'SFMono-Regular', 'Menlo', 'monospace'],
      },
      colors: {
        // Near-black ground and the glass panels that sit on it.
        ink: {
          950: '#06080a',
          900: '#0c1014',
          800: '#141a20',
        },
        // Text, from brightest to quietest. "fog" still passes 4.5:1 on ink-900.
        snow: '#f2f5f7',
        haze: '#b5bec7',
        fog: '#8f9aa5',
        // The one accent.
        mint: {
          DEFAULT: '#7cf2b0',
          100: '#dcfdeb',
          200: '#b6ffd6',
          400: '#7cf2b0',
          600: '#3fbf7f',
        },
      },
      keyframes: {
        rise: {
          from: { opacity: '0', transform: 'translateY(6px)', filter: 'blur(4px)' },
          to: { opacity: '1', transform: 'none', filter: 'none' },
        },
        blink: { '50%': { opacity: '0' } },
        pulse2: { '50%': { opacity: '0.35' } },
      },
      animation: {
        rise: 'rise .6s cubic-bezier(.2,.7,.2,1) both',
        blink: 'blink 1.1s steps(1) infinite',
        pulse2: 'pulse2 1.6s ease-in-out infinite',
      },
    },
  },
  plugins: [],
}
