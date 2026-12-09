import { createHash } from 'node:crypto';
import { copyFile, mkdir, mkdtemp, readFile, rename, rm, stat, writeFile } from 'node:fs/promises';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { transform } from 'esbuild';

const root = fileURLToPath(new URL('../', import.meta.url));
const stage = await mkdtemp(join(root, '.build-'));
const output = join(stage, 'site');
const dist = join(root, 'dist');
const read = path => readFile(join(root, path), 'utf8');
const readJSON = async path => JSON.parse(await read(path));

async function writeAsset(stem, extension, source) {
  const { code } = await transform(source, {
    loader: extension, minify: true, target: 'es2022',
    ...(extension === 'js' ? { format: 'iife' } : {})
  });
  const hash = createHash('sha256').update(code).digest('hex').slice(0, 16);
  const path = 'assets/' + stem + '.' + hash + '.' + extension;
  await writeFile(join(output, path), code);
  return path;
}

async function runtimeFiles() {
  const files = new Set([
    ...['district-grid','employment','land-use','landscapes','marine-cells','provinces','rivers','towns'].map(n=>'data/'+n+'.json'),
    ...['board-context','board-survey','district-texture','relief'].map(n=>'data/topo/'+n+'.webp'),
    ...['city-mills','country-context','crops','railways','reclaimed-land','river-gauges','stations','wonders'].map(n=>'data/topo/'+n+'.json'),
    'data/coast/search.json','data/city-board/density.json','data/city-board/landmarks.json',
    'data/roads/overview.json','data/roads/overview.json.gz'
  ]);
  for (const [dir, index] of [['cbs','index'],['roads','index'],['use','manifest']]) {
    const path = 'data/'+dir+'/'+index+'.json';
    files.add(path);
    const list = await readJSON(path);
    for (const key of list.tiles ?? list) files.add('data/'+dir+'/'+key+'.json');
  }
  for (const [, , x, y] of await readJSON('data/towns.json')) {
    files.add('data/city-board/'+Math.floor(x/20000)+'-'+Math.floor((y-300000)/20000)+'.json');
  }
  for (const id of Object.keys((await readJSON('data/topo/wonders.json')).sites)) {
    files.add('data/topo/wonder-photos/'+id+'.webp');
  }
  return files;
}

try {
  await mkdir(join(output,'assets'), {recursive:true});
  let html = await read('index.html');
  const tags = [...html.matchAll(/<script src="([^"?]+)(?:\?[^"]*)?" defer><\/script>/g)];
  if (!tags.length) throw Error('Missing atlas scripts');
  const scripts = await Promise.all(tags.map(tag=>read(tag[1])));
  const js = await writeAsset('atlas', 'js', scripts.join('\n;\n'));
  for (const tag of tags) html = html.replace(tag[0], tag === tags[0] ? '<script src="'+js+'" defer></script>' : '');
  const css = await writeAsset('atlas', 'css', await read('style.css'));
  if (!/href="style\.css(?:\?[^"]*)?"/.test(html)) throw Error('Missing stylesheet');
  await writeFile(join(output, 'index.html'), html.replace(/href="style\.css(?:\?[^"]*)?"/, 'href="'+css+'"'));
  const files = await runtimeFiles();
  for (const file of files) {
    const dest = join(output, file);
    await mkdir(dirname(dest), {recursive:true});
    await copyFile(join(root,file),dest);
  }

  // Preserve the last successful output if any input or publish step fails.
  const backup = join(stage,'previous');
  const exists = await stat(dist).then(()=>true, e=>{if(e.code==='ENOENT') return false; throw e;});
  if (exists) await rename(dist,backup);
  try { await rename(output,dist); }
  catch (error) { if (exists) await rename(backup,dist); throw error; }
  console.log('Built '+relative(root,dist)+'/ with '+files.size+' map assets.');
} finally {
  await rm(stage,{recursive:true,force:true});
}
