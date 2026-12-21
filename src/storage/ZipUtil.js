/**
 * ZipUtil.js - Pure JavaScript standard ZIP archive encoder & decoder (no dependencies).
 * Produces valid PKZIP archives readable by Windows Explorer, macOS Archive Utility, unzip, etc.
 */

const CRC_TABLE = new Uint32Array(256);
for (let i = 0; i < 256; i++) {
    let c = i;
    for (let j = 0; j < 8; j++) {
        c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    }
    CRC_TABLE[i] = c >>> 0;
}

export function crc32(bytes) {
    let crc = 0xffffffff;
    for (let i = 0; i < bytes.length; i++) {
        crc = CRC_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
    }
    return (crc ^ 0xffffffff) >>> 0;
}

function toUint8Array(data) {
    if (data instanceof Uint8Array) return data;
    if (data instanceof ArrayBuffer) return new Uint8Array(data);
    if (typeof data === 'string') return new TextEncoder().encode(data);
    return new Uint8Array(0);
}

/**
 * Create a ZIP archive Uint8Array from an array of { path: string, data: string|Uint8Array|ArrayBuffer }.
 */
export function createZip(entries) {
    const encoder = new TextEncoder();
    const localParts = [];
    const centralParts = [];
    let offset = 0;

    for (const entry of entries) {
        const nameBytes = encoder.encode(entry.path.replace(/^\/+/, ''));
        const dataBytes = toUint8Array(entry.data);
        const crc = crc32(dataBytes);
        const size = dataBytes.length;

        // Local file header (30 bytes + name)
        const local = new Uint8Array(30 + nameBytes.length);
        const lv = new DataView(local.buffer);
        lv.setUint32(0, 0x04034b50, true); // Local header signature
        lv.setUint16(4, 20, true);         // Version needed
        lv.setUint16(6, 0x0800, true);     // UTF-8 flag
        lv.setUint16(8, 0, true);          // Method: STORE (0)
        lv.setUint16(10, 0, true);         // Mod time
        lv.setUint16(12, 0x5421, true);    // Mod date
        lv.setUint32(14, crc, true);       // CRC-32
        lv.setUint32(18, size, true);      // Compressed size
        lv.setUint32(22, size, true);      // Uncompressed size
        lv.setUint16(26, nameBytes.length, true);
        lv.setUint16(28, 0, true);         // Extra field length
        local.set(nameBytes, 30);

        localParts.push(local, dataBytes);

        // Central directory header (46 bytes + name)
        const central = new Uint8Array(46 + nameBytes.length);
        const cv = new DataView(central.buffer);
        cv.setUint32(0, 0x02014b50, true); // Central header signature
        cv.setUint16(4, 20, true);         // Version made by
        cv.setUint16(6, 20, true);         // Version needed
        cv.setUint16(8, 0x0800, true);     // UTF-8 flag
        cv.setUint16(10, 0, true);         // Method: STORE (0)
        cv.setUint16(12, 0, true);         // Mod time
        cv.setUint16(14, 0x5421, true);    // Mod date
        cv.setUint32(16, crc, true);       // CRC-32
        cv.setUint32(20, size, true);      // Compressed size
        cv.setUint32(24, size, true);      // Uncompressed size
        cv.setUint16(28, nameBytes.length, true);
        cv.setUint16(30, 0, true);         // Extra length
        cv.setUint16(32, 0, true);         // Comment length
        cv.setUint16(34, 0, true);         // Disk start
        cv.setUint16(36, 0, true);         // Internal attrs
        cv.setUint32(38, 0, true);         // External attrs
        cv.setUint32(42, offset, true);    // Local header offset
        central.set(nameBytes, 46);

        centralParts.push(central);
        offset += local.length + dataBytes.length;
    }

    const centralSize = centralParts.reduce((s, p) => s + p.length, 0);
    const eocd = new Uint8Array(22);
    const ev = new DataView(eocd.buffer);
    ev.setUint32(0, 0x06054b50, true); // End of central directory
    ev.setUint16(4, 0, true);
    ev.setUint16(6, 0, true);
    ev.setUint16(8, entries.length, true);
    ev.setUint16(10, entries.length, true);
    ev.setUint32(12, centralSize, true);
    ev.setUint32(16, offset, true);
    ev.setUint16(20, 0, true);

    const totalLen = offset + centralSize + eocd.length;
    const output = new Uint8Array(totalLen);
    let cursor = 0;
    for (const part of localParts) {
        output.set(part, cursor);
        cursor += part.length;
    }
    for (const part of centralParts) {
        output.set(part, cursor);
        cursor += part.length;
    }
    output.set(eocd, cursor);
    return output;
}

/**
 * Parse a ZIP archive ArrayBuffer or Uint8Array into Map<path, Uint8Array>.
 * Supports STORE (0) and DEFLATE (8 via browser DecompressionStream).
 */
export async function readZip(buffer) {
    const bytes = toUint8Array(buffer);
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const decoder = new TextDecoder();

    // Locate EOCD scanning backward from end
    let eocdOffset = -1;
    for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65558); i--) {
        if (view.getUint32(i, true) === 0x06054b50) {
            eocdOffset = i;
            break;
        }
    }
    if (eocdOffset < 0) {
        throw new Error('Invalid ZIP archive: End of central directory not found.');
    }

    const totalEntries = view.getUint16(eocdOffset + 10, true);
    let cdOffset = view.getUint32(eocdOffset + 16, true);
    const files = new Map();

    for (let i = 0; i < totalEntries; i++) {
        if (view.getUint32(cdOffset, true) !== 0x02014b50) {
            throw new Error('Invalid ZIP archive: Corrupted central directory header.');
        }
        const method = view.getUint16(cdOffset + 10, true);
        const compressedSize = view.getUint32(cdOffset + 20, true);
        const nameLen = view.getUint16(cdOffset + 28, true);
        const extraLen = view.getUint16(cdOffset + 30, true);
        const commentLen = view.getUint16(cdOffset + 32, true);
        const localOffset = view.getUint32(cdOffset + 42, true);

        const name = decoder.decode(bytes.subarray(cdOffset + 46, cdOffset + 46 + nameLen));
        cdOffset += 46 + nameLen + extraLen + commentLen;

        if (name.endsWith('/')) continue;

        const localNameLen = view.getUint16(localOffset + 26, true);
        const localExtraLen = view.getUint16(localOffset + 28, true);
        const dataStart = localOffset + 30 + localNameLen + localExtraLen;
        const rawSlice = bytes.slice(dataStart, dataStart + compressedSize);

        if (method === 0) {
            files.set(name, rawSlice);
        } else if (method === 8) {
            if (typeof DecompressionStream !== 'undefined') {
                const ds = new DecompressionStream('deflate-raw');
                const writer = ds.writable.getWriter();
                writer.write(rawSlice);
                writer.close();
                const out = await new Response(ds.readable).arrayBuffer();
                files.set(name, new Uint8Array(out));
            } else {
                throw new Error(`Unsupported ZIP compression (deflate) for entry: ${name}`);
            }
        } else {
            throw new Error(`Unsupported ZIP compression method (${method}) for entry: ${name}`);
        }
    }

    return files;
}
