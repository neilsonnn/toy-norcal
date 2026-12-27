import {defineConfig} from 'vite'
export default defineConfig({
  base: './',
  server:{fs:{deny:['**/.env*','**/.git/**','**/.studio/**','**/references/**','**/films/**']}},
  build: {target:'es2022'},
})
