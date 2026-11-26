#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = path.dirname(fileURLToPath(import.meta.url));
const kbDir = path.resolve(dir, '../../data/kb53');
const assetDir = path.join(dir, '页面资源');

fs.mkdirSync(assetDir, { recursive: true });
const book = fs.readFileSync(path.join(kbDir, 'book.json'), 'utf8').trim();
const rel = fs.readFileSync(path.join(kbDir, 'relations.json'), 'utf8').trim();

fs.writeFileSync(path.join(assetDir, 'book.js'), `window.BOOK=${book};\n`);
fs.writeFileSync(path.join(assetDir, 'relations.js'), `window.REL=${rel};\n`);
console.log('Synced 页面资源/{book.js,relations.js} from ../../data/kb53/');
