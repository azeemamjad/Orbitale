import {readFileSync,writeFileSync} from 'node:fs'
const sources=[
  '@fontsource-variable/dm-sans/LICENSE','@fontsource/instrument-serif/LICENSE',
  'lucide/LICENSE','xmlchars/LICENSE','mediabunny/LICENSE',
  'h264-mp4-encoder/LICENSE.md','h264-mp4-encoder/THIRD_PARTY_LICENSES.md'
]
writeFileSync('public/third-party.txt',sources.map(s=>`${s}\n\n${readFileSync('node_modules/'+s,'utf8')}`).join('\n\n'))
