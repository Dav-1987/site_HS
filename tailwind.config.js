/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        background: 'rgb(var(--color-background) / <alpha-value>)',
        primary: 'rgb(var(--color-primary) / <alpha-value>)',
        secondary: 'rgb(var(--color-secondary) / <alpha-value>)',
        accent: 'rgb(var(--color-accent) / <alpha-value>)',
        'accent-text': 'rgb(var(--color-accent-text) / <alpha-value>)',
        surface: 'rgb(var(--color-surface) / <alpha-value>)',
        danger: 'rgb(var(--color-danger) / <alpha-value>)',
        sale: 'rgb(var(--color-sale) / <alpha-value>)',
        promo: 'rgb(var(--color-promo) / <alpha-value>)',
        // The reservation dialog's WhatsApp button, and nothing else: the
        // green is what people recognise at a glance. Fixed, not themed — the
        // ink is dark on every season's palette, white on this green would
        // read 2:1.
        // `dark` is WhatsApp's own deep green, for its name set as text: the
        // bright one reads 1.7:1 on the beige, this one 6:1.
        whatsapp: { DEFAULT: '#25D366', hover: '#1EBE5A', ink: '#0B3B1F', dark: '#075E54' },
      },
      fontFamily: {
        serif: ['"Oswald"', 'sans-serif'],
        sans: ['"Montserrat"', 'sans-serif'],
      },
      letterSpacing: {
        tightest: '-0.05em',
        'widest-xl': '0.3em',
      },
      transitionTimingFunction: {
        spring: 'cubic-bezier(0.175, 0.885, 0.32, 1.275)',
      },
      boxShadow: {
        elevated: '0 10px 30px -5px rgba(0,0,0,0.03)',
        floating: '0 20px 50px -10px rgba(0,0,0,0.08)',
        'glow-accent': '0 0 25px rgba(196, 162, 101, 0.35)',
      },
      keyframes: {
        'fade-in': {
          '0%': { opacity: '0' },
          '100%': { opacity: '1' },
        },
        shimmer: {
          '0%': { backgroundPosition: '200% 0' },
          '100%': { backgroundPosition: '-200% 0' },
        },
        // Attention on arrival, not a heartbeat: the gift announces itself twice
        // and then holds still. Transform only, so it costs no layout and the
        // element's box never moves the text around it.
        'gift-pulse': {
          '0%, 100%': { transform: 'scale(1)' },
          '50%': { transform: 'scale(1.07)' },
        },
      },
      animation: {
        'fade-in': 'fade-in 0.6s ease-out forwards',
        shimmer: 'shimmer 1.6s linear infinite',
        'gift-pulse': 'gift-pulse 0.85s ease-in-out 2',
      },
    },
  },
  plugins: [],
};
