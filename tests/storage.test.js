/**
 * storage.test.js - Verifies ZipUtil round-trip encoding/decoding and CRC32 integrity.
 */
import assert from 'node:assert/strict';
import { deflateRawSync } from 'node:zlib';
import { createZip, readZip, crc32 } from '../src/storage/ZipUtil.js';
import { ProjectStorage } from '../src/storage/ProjectStorage.js';

const encoder = new TextEncoder();
const decoder = new TextDecoder();

const payload = { hello: 'aurora', count: 42 };
const binary = new Uint8Array([0, 1, 2, 3, 255, 128, 64]);

const zipBytes = createZip([
    { path: 'project.json', data: JSON.stringify(payload) },
    { path: 'assets/sample.bin', data: binary }
]);

assert.ok(zipBytes.length > 0, 'ZIP should be non-empty');
assert.equal(crc32(encoder.encode('123456789')), 0xcbf43926, 'CRC32 standard vector must match');

const extracted = await readZip(zipBytes);
assert.equal(extracted.size, 2, 'ZIP should contain 2 files');
assert.deepEqual(JSON.parse(decoder.decode(extracted.get('project.json'))), payload);
assert.deepEqual(Array.from(extracted.get('assets/sample.bin')), Array.from(binary));

// The reader also accepts raw-DEFLATE archives, not just the STORE format we write.
const deflatedPayload = encoder.encode('deflated archive payload');
const deflatedName = encoder.encode('compressed.txt');
const compressedPayload = new Uint8Array(deflateRawSync(deflatedPayload));
const local = new Uint8Array(30 + deflatedName.length);
const localView = new DataView(local.buffer);
localView.setUint32(0, 0x04034b50, true); localView.setUint16(4, 20, true);
localView.setUint16(6, 0x0800, true); localView.setUint16(8, 8, true);
localView.setUint32(14, crc32(deflatedPayload), true);
localView.setUint32(18, compressedPayload.length, true); localView.setUint32(22, deflatedPayload.length, true);
localView.setUint16(26, deflatedName.length, true); local.set(deflatedName, 30);
const central = new Uint8Array(46 + deflatedName.length);
const centralView = new DataView(central.buffer);
centralView.setUint32(0, 0x02014b50, true); centralView.setUint16(4, 20, true);
centralView.setUint16(6, 20, true); centralView.setUint16(8, 0x0800, true);
centralView.setUint16(10, 8, true); centralView.setUint32(16, crc32(deflatedPayload), true);
centralView.setUint32(20, compressedPayload.length, true); centralView.setUint32(24, deflatedPayload.length, true);
centralView.setUint16(28, deflatedName.length, true); central.set(deflatedName, 46);
const end = new Uint8Array(22); const endView = new DataView(end.buffer);
endView.setUint32(0, 0x06054b50, true); endView.setUint16(8, 1, true); endView.setUint16(10, 1, true);
endView.setUint32(12, central.length, true); endView.setUint32(16, local.length + compressedPayload.length, true);
const deflatedZip = new Uint8Array(local.length + compressedPayload.length + central.length + end.length);
let zipCursor = 0;
for (const part of [local, compressedPayload, central, end]) { deflatedZip.set(part, zipCursor); zipCursor += part.length; }
assert.equal(decoder.decode((await readZip(deflatedZip)).get('compressed.txt')), 'deflated archive payload');

const corruptedZip = zipBytes.slice();
corruptedZip[30 + 'project.json'.length] ^= 1;
await assert.rejects(() => readZip(corruptedZip), /CRC mismatch/);
await assert.rejects(() => readZip(zipBytes, { maxArchiveBytes: 1 }), /size limit/);
await assert.rejects(() => readZip(createZip([{ path: '../escape.txt', data: 'nope' }])), /Invalid ZIP entry path/);
await assert.rejects(() => readZip(zipBytes, { maxEntries: 1 }), /too many entries/);

// ProjectStorage fallback (memory mode in Node)
const storage = new ProjectStorage();
await storage.saveProject({ id: 'p1', name: 'Test Project', scenes: [] });
const loaded = await storage.getProject('p1');
assert.equal(loaded.name, 'Test Project');
await storage.deleteProject('p1');
assert.equal(await storage.getProject('p1'), null);
const personalModel = { id: 'toolbox-model-1', name: 'Test Model', trees: [] };
await storage.savePersonalToolboxModel(personalModel);
assert.deepEqual(await storage.listPersonalToolboxModels(), [personalModel]);
await storage.deletePersonalToolboxModel(personalModel.id);
assert.deepEqual(await storage.listPersonalToolboxModels(), []);

console.log('PASS storage.test.js (ZIP round-trip, CRC32 vector, ProjectStorage CRUD, personal Toolbox)');
