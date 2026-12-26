// Run node build.mjs to refresh the portable, offline edition.
import { readFileSync, writeFileSync } from 'node:fs';
const base = new URL('./public/modules/acoustic-room/', import.meta.url);
const read = file => readFileSync(new URL(file,base),'utf8').trim();
const embed = (file,mime) => 'data:'+mime+';base64,'+readFileSync(new URL(file,base)).toString('base64');
const css = read('studio.css').replace('assets/inter-latin-wght-normal.woff2',
    embed('assets/inter-latin-wght-normal.woff2','font/woff2'));
const sprite = read('assets/icons.svg').replace('<svg ','<svg style="display:none" ');
const scripts = ['wavEncoder.js','geometry.js','roomScene.js','audioEngine.js','studio.js']
    .map(file=>read(file).replace(/^import .*;$/gm,'').replace(/^export /gm,''))
    .join('\n').replaceAll('assets/icons.svg#','#');
const licenses = ['inter','lucide'].map(name=>read('assets/'+name+'-LICENSE.txt')).join('\n');
const html = read('index.html')
    .replaceAll('assets/mark.svg',embed('assets/mark.svg','image/svg+xml'))
    .replace(/<link rel="preload".*>/,'')
    .replace('<link rel="stylesheet" href="studio.css">',()=>'<style>'+css+'</style>')
    .replace('<body>','<body>'+sprite)
    .replace('<script type="module" src="studio.js"></script>',()=>'<script type="module">'+scripts+'</script>')
    .replace('</body>',()=>'<!--\n'+licenses+'\n-->\n</body>');
writeFileSync(new URL('index.html',import.meta.url), html);


