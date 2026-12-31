import {defineConfig} from 'vite'
export default defineConfig({
  optimizeDeps:{include:['mediabunny','h264-mp4-encoder','saxes','lucide']},
  server:{watch:{ignored:['**/.cache/**']},fs:{deny:['.env','.env.*','*.{crt,pem}','**/.git/**','**/.cache/**']}},
  worker:{format:'es'}
})
