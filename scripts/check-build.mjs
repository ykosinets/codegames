import {readFile,readdir} from 'node:fs/promises';
import {Script} from 'node:vm';
import assert from 'node:assert/strict';
for(const file of ['viewer/app.js','admin/admin.js'])new Script(await readFile('dist/'+file,'utf8'),{filename:file});
assert.deepEqual((await readdir('dist')).sort(),['admin','index.html','instructions.html','server','viewer']);
assert.deepEqual((await readdir('dist/admin')).sort(),['admin.js','index.html']);
const viewer=await readFile('dist/index.html','utf8'),admin=await readFile('dist/admin/index.html','utf8'),instructions=await readFile('dist/instructions.html','utf8');
assert.ok(viewer.includes('id="rulesButton"')&&viewer.includes('id="eventCountdown"')&&!viewer.includes('textarea'));
assert.ok(!admin.includes('name="activeGame"')&&admin.includes('popovertarget'));
for(const page of [viewer,admin,instructions])assert.ok(!page.includes('/event/')&&!page.includes('Team practice')&&!page.includes('For the host'));
console.log('Validated the three-page build and removal of retired interfaces');

new Script(await readFile('dist/server/compile-strategy.cjs','utf8'));
