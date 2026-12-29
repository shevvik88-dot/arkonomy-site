// The first set as it was exported (commit 17c4aef), unpacked for the scripts: node extract.mjs <folder with that valley/> <work dir>/
import fs from 'node:fs'; import path from 'node:path'; import { pathToFileURL } from 'node:url';
const [from, S] = process.argv.slice(2), load = (n) => import(pathToFileURL(path.resolve(from, n)).href), put = (n, s) => fs.writeFileSync(S + n, Buffer.from(s, 'base64'));
const land = await load('land.js'), props = await load('props-shape.js');
for (const n of ['ground', 'paint', 'plants']) put(`${n}.bin`, land[n]);
fs.writeFileSync(`${S}rows.json`, JSON.stringify([...land.rows])); put('props.pts', props.points); put('props.idx', props.faces); fs.writeFileSync(`${S}parts.json`, JSON.stringify(props.parts));
