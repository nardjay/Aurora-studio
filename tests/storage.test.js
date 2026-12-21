/**
 * storage.test.js - Verifies ZipUtil round-trip encoding/decoding and CRC32 integrity.
 */
import assert from 'node:assert/strict';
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

// ProjectStorage fallback (memory mode in Node)
const storage = new ProjectStorage();
await storage.saveProject({ id: 'p1', name: 'Test Project', scenes: [] });
const loaded = await storage.getProject('p1');
assert.equal(loaded.name, 'Test Project');
await storage.deleteProject('p1');
assert.equal(await storage.getProject('p1'), null);

console.log('PASS storage.test.js (ZIP round-trip, CRC32 vector, ProjectStorage CRUD)');
