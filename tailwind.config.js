/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      // The site's content width (see --page in src/index.css); -pad adds the 1.5rem side padding
      maxWidth: { page: 'var(--page)', 'page-pad': 'calc(var(--page) + 3rem)' },
      // The app uses font-sans, which otherwise means each device's own system font
      fontFamily: { sans: ['Inter', 'ui-sans-serif', 'system-ui', 'sans-serif'] },
    },
  },
  plugins: [],
};
