// Standalone build output. In check mode keep generated files in memory
// and reference unchanged assets on disk until the audit reads them.
import * as fs from 'node:fs';
import { basename, dirname, resolve, sep } from 'node:path';

export function siteFiles(directory, check = false) {
  const root = resolve(directory);
  const files = new Map(), directories = new Map();
  const inside = path => path === root || path.startsWith(root + sep);
  const destination = path => {
    path = resolve(path);
    if (!inside(path)) throw new Error('Output must remain inside the preview directory');
    return path;
  };
  function register(path, folder) {
    if (path === root) return;
    const owner = dirname(path);
    if (!directories.has(owner)) mkdirSync(owner);
    directories.get(owner).set(basename(path), folder);
  }
  function mkdirSync(path) {
    path = destination(path);
    if (!check) return fs.mkdirSync(path, { recursive: true });
    if (files.has(path)) throw new Error('File cannot also be a directory');
    if (!directories.has(path)) {
      register(path, true);
      directories.set(path, new Map());
    }
  }
  function writeFileSync(path, data) {
    path = destination(path);
    if (!check) return fs.writeFileSync(path, data);
    if (directories.has(path)) throw new Error('Cannot write over a directory');
    register(path, false);
    files.set(path, { data: Buffer.from(data) });
  }
  function copyFile(source, path) {
    path = destination(path);
    if (!check) return fs.copyFileSync(source, path);
    if (inside(resolve(source))) throw new Error('A source must be outside the output tree');
    if (directories.has(path)) throw new Error('Cannot write over a directory');
    register(path, false);
    files.set(path, { source });
  }
  function existsSync(path) {
    path = resolve(path);
    return check && inside(path) ? files.has(path) || directories.has(path) : fs.existsSync(path);
  }
  function readFileSync(path, encoding) {
    path = resolve(path);
    if (!check || !inside(path)) return fs.readFileSync(path, encoding);
    const record = files.get(path);
    if (!record) throw new Error('Missing output file ' + basename(path));
    if (record.source) return fs.readFileSync(record.source, encoding);
    return encoding ? record.data.toString(encoding) : record.data;
  }
  function statSync(path) {
    path = resolve(path);
    if (!check || !inside(path)) return fs.statSync(path);
    const record = files.get(path);
    if (!record && !directories.has(path)) throw new Error('Unknown output path');
    const size = record?.source ? fs.statSync(record.source).size : record?.data.length || 0;
    return { size, isDirectory: () => !record, isFile: () => !!record };
  }
  function readdirSync(path, options) {
    path = resolve(path);
    if (!check || !inside(path)) return fs.readdirSync(path, options);
    const children = directories.get(path);
    if (!children) throw new Error('Missing output directory');
    return [...children.keys()].sort().map(name => options?.withFileTypes
      ? { name, isDirectory: () => children.get(name), isFile: () => !children.get(name) } : name);
  }
  return { files, mkdirSync, writeFileSync, copyFile, existsSync, readFileSync, statSync, readdirSync };
}
