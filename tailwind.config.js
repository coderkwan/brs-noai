/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./app/**/*.{js,jsx}', './components/**/*.{js,jsx}'],
  theme: {
    extend: {
      fontFamily: { sans: ['"Trebuchet MS"', 'Arial', 'sans-serif'] },
      colors: {
        ink: {
          950: '#202e25',
          800: '#123d2c',
          600: '#354b3d',
          400: '#4b5d52',
          200: '#8da597',
          100: '#d6e0d5',
          50:  '#fbfaf6',
        },
        forest: {
          700: '#0c2f23',
          600: '#123d2c',
          500: '#2d7a56',
          400: '#3d9970',
          100: '#d6e0d5',
          50:  '#eaf0e8',
        },
        amber: {
          600: '#b45309',
          100: '#fef3c7',
          50:  '#fffbeb',
        },
        rose: {
          600: '#be123c',
          100: '#ffe4e6',
          50:  '#fff1f2',
        },
      },
    },
  },
  plugins: [],
}
