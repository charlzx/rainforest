import assert from 'node:assert/strict';
import { readFileSync, readdirSync, mkdtempSync, cpSync, mkdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
const {buildCommand,outputDirectory} = JSON.parse(readFileSync('vercel.json'));
assert.ok(buildCommand.length <= 256);
for (const directory of ['.', 'assets', 'tools/assets']) {
  const root = mkdtempSync(join(tmpdir(),'rainforest-'));
  try {
    const paths = ['assets','index.html','js','vendor'];
    for (const path of paths) cpSync(path, join(root,path),{recursive:true});
    const cwd = join(root,directory);
    mkdirSync(cwd,{recursive:true});
    execFileSync('sh',['-ec',buildCommand],{cwd});
    const out = join(cwd,outputDirectory);
    assert.deepEqual(readdirSync(out).sort(),paths);
    for (const path of paths) {
      const files = path==='index.html' ? [path] :
        readdirSync(path,{recursive:true,withFileTypes:true}).filter(e=>e.isFile()).map(e=>join(e.parentPath,e.name));
      for (const file of files) assert.ok(readFileSync(file).equals(readFileSync(join(out,file))),file);
    }
  } finally {
    rmSync(root,{recursive:true,force:true});
  }
}
console.log('Deployment paths passed');
