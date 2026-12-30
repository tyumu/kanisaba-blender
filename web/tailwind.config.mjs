/** @type {import('tailwindcss').Config} */
export default {
  content: ['./src/**/*.{astro,html,js,jsx,md,mdx,svelte,ts,tsx,vue}'],
  theme: {
    extend: {
      colors: {
        blender: {
          bg: '#1d1d1d',
          panel: '#282828',
          header: '#303030',
          border: '#3d3d3d',
          accent: '#ea7600',
          blue: '#4772b3',
        },
      },
    },
  },
  plugins: [],
};
