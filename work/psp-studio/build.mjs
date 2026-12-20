import {build} from 'esbuild';
import {readFile,writeFile,mkdir,readdir} from 'node:fs/promises';
import path from 'node:path';
import { parseArgs } from 'node:util';

const root = import.meta.dirname;
const { values: options } = parseArgs({ options: { output: { type: 'string' } } });
const buildStarted = performance.now();
// Blender assets already include their faceplates. Do not triangulate or
// bundle a second shell, and do not decode all four on the first page load.
const result = await build({
  entryPoints: [path.join(root, 'app.js')], bundle: true, loader: { '.bin': 'base64' },
  write: false, minify: true, format: 'iife', target: 'es2020', legalComments: 'inline',
});
const html=await readFile(path.join(root,'index.html'),'utf8');
const css=await readFile(path.join(root,'style.css'),'utf8');
const code=result.outputFiles[0].text.replaceAll('</script','<\\/script');
const runtimePackages = ['three'];
const licenses = await Promise.all(runtimePackages.map(async name => {
  const directory = path.join(root,'node_modules',name);
  const file = (await readdir(directory)).find(file => /^licen[sc]e/i.test(file));
  if (!file) throw new Error(`Missing bundled license for ${name}`);
  const license = await readFile(path.join(directory, file), 'utf8');
  // The decoder ships inside Three's addons and uses the same MIT terms.
  return name === 'three'
    ? `three.js and fflate 0.8.2\nfflate Copyright (c) 2023 Arjun Barrett\n${license}`
    : `${name}\n${license}`;
}));
const output=options.output ? path.resolve(options.output) : path.resolve(root,'../../outputs/psp-3000.html');
await mkdir(path.dirname(output),{recursive:true});
await writeFile(output,html.replace('/*__STYLE__*/',()=>css).replace('/*__SCRIPT__*/',()=>code).replace('</html>',`<!-- Bundled runtime licenses:\n${licenses.join('\n\n')}\n-->\n</html>`));
console.log(`Built ${output} (${Math.round((await readFile(output)).length/1024)} KB) in ${((performance.now() - buildStarted) / 1000).toFixed(2)}s; bundled, no remote assets.`);
