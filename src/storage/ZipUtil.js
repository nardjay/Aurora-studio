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
 * Parse a ZIP archive into Map<path, Uint8Array>. ZIP64 and encrypted entries
 * are intentionally unsupported. Limits protect the browser from hostile archives.
 */
export async function readZip(buffer, options = {}) {
    const limits = {
        maxArchiveBytes: options.maxArchiveBytes ?? 256 * 1024 * 1024,
        maxEntries: options.maxEntries ?? 10000,
        maxEntryBytes: options.maxEntryBytes ?? 128 * 1024 * 1024,
        maxTotalBytes: options.maxTotalBytes ?? 512 * 1024 * 1024
    };
    const bytes = toUint8Array(buffer);
    if (bytes.length > limits.maxArchiveBytes) throw new Error('ZIP archive exceeds the size limit.');
    if (bytes.length < 22) throw new Error('Invalid ZIP archive: End of central directory not found.');
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const decoder = new TextDecoder('utf-8', { fatal: true });
    const hasRange = (offset, length) => Number.isSafeInteger(offset) && Number.isSafeInteger(length) &&
        offset >= 0 && length >= 0 && offset + length <= bytes.length;

    let eocdOffset = -1;
    for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65558); i--) {
        if (view.getUint32(i, true) === 0x06054b50) { eocdOffset = i; break; }
    }
    if (eocdOffset < 0 || !hasRange(eocdOffset, 22)) {
        throw new Error('Invalid ZIP archive: End of central directory not found.');
    }
    const disk = view.getUint16(eocdOffset + 4, true);
    const cdDisk = view.getUint16(eocdOffset + 6, true);
    const diskEntries = view.getUint16(eocdOffset + 8, true);
    const totalEntries = view.getUint16(eocdOffset + 10, true);
    const cdSize = view.getUint32(eocdOffset + 12, true);
    let cdOffset = view.getUint32(eocdOffset + 16, true);
    const commentLength = view.getUint16(eocdOffset + 20, true);
    if (disk !== 0 || cdDisk !== 0 || diskEntries !== totalEntries) {
        throw new Error('Invalid ZIP archive: Multi-disk archives are not supported.');
    }
    if (totalEntries === 0xffff || cdSize === 0xffffffff || cdOffset === 0xffffffff) {
        throw new Error('Invalid ZIP archive: ZIP64 archives are not supported.');
    }
    if (totalEntries > limits.maxEntries) throw new Error('ZIP archive contains too many entries.');
    if (!hasRange(eocdOffset, 22 + commentLength) || eocdOffset + 22 + commentLength !== bytes.length ||
        !hasRange(cdOffset, cdSize) || cdOffset + cdSize > eocdOffset) {
        throw new Error('Invalid ZIP archive: Central directory is out of bounds.');
    }
    const cdEnd = cdOffset + cdSize;
    const files = new Map();
    let totalUncompressed = 0;

    const inflate = async (compressed, expectedSize, name) => {
        if (typeof DecompressionStream === 'undefined') {
            throw new Error(`Unsupported ZIP compression (deflate) for entry: ${name}`);
        }
        const stream = new Blob([compressed]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
        const reader = stream.getReader();
        const chunks = [];
        let size = 0;
        try {
            while (true) {
                const { value, done } = await reader.read();
                if (done) break;
                size += value.byteLength;
                if (size > expectedSize || size > limits.maxEntryBytes) {
                    await reader.cancel();
                    throw new Error(`ZIP entry exceeds its declared size: ${name}`);
                }
                chunks.push(value);
            }
        } finally { reader.releaseLock(); }
        if (size !== expectedSize) throw new Error(`Invalid ZIP archive: Incorrect uncompressed size for ${name}`);
        const out = new Uint8Array(size);
        let cursor = 0;
        for (const chunk of chunks) { out.set(chunk, cursor); cursor += chunk.length; }
        return out;
    };

    for (let i = 0; i < totalEntries; i++) {
        if (!hasRange(cdOffset, 46) || view.getUint32(cdOffset, true) !== 0x02014b50) {
            throw new Error('Invalid ZIP archive: Corrupted central directory header.');
        }
        const flags = view.getUint16(cdOffset + 8, true);
        const method = view.getUint16(cdOffset + 10, true);
        const crc = view.getUint32(cdOffset + 16, true);
        const compressedSize = view.getUint32(cdOffset + 20, true);
        const uncompressedSize = view.getUint32(cdOffset + 24, true);
        const nameLen = view.getUint16(cdOffset + 28, true);
        const extraLen = view.getUint16(cdOffset + 30, true);
        const entryCommentLen = view.getUint16(cdOffset + 32, true);
        const localOffset = view.getUint32(cdOffset + 42, true);
        const recordLength = 46 + nameLen + extraLen + entryCommentLen;
        if (!hasRange(cdOffset, recordLength) || cdOffset + recordLength > cdEnd) {
            throw new Error('Invalid ZIP archive: Central directory entry is out of bounds.');
        }
        let name;
        try { name = decoder.decode(bytes.subarray(cdOffset + 46, cdOffset + 46 + nameLen)); }
        catch { throw new Error('Invalid ZIP archive: Entry name is not valid UTF-8.'); }
        cdOffset += recordLength;

        if ((flags & 1) !== 0) throw new Error(`Encrypted ZIP entries are not supported: ${name}`);
        if (compressedSize === 0xffffffff || uncompressedSize === 0xffffffff || localOffset === 0xffffffff) {
            throw new Error('Invalid ZIP archive: ZIP64 entries are not supported.');
        }
        if (!name || name.includes('\\') || name.includes('\0') || name.startsWith('/') ||
            name.split('/').some(part => part === '..' || part === '.')) {
            throw new Error(`Invalid ZIP entry path: ${name}`);
        }
        if (name.endsWith('/')) continue;
        if (files.has(name)) throw new Error(`Invalid ZIP archive: Duplicate entry ${name}`);
        if (uncompressedSize > limits.maxEntryBytes) throw new Error(`ZIP entry exceeds the size limit: ${name}`);
        totalUncompressed += uncompressedSize;
        if (totalUncompressed > limits.maxTotalBytes) throw new Error('ZIP archive exceeds the uncompressed size limit.');
        if (method !== 0 && method !== 8) throw new Error(`Unsupported ZIP compression method (${method}) for entry: ${name}`);
        if (!hasRange(localOffset, 30) || view.getUint32(localOffset, true) !== 0x04034b50) {
            throw new Error(`Invalid ZIP archive: Corrupted local header for ${name}`);
        }
        const localNameLen = view.getUint16(localOffset + 26, true);
        const localExtraLen = view.getUint16(localOffset + 28, true);
        const dataStart = localOffset + 30 + localNameLen + localExtraLen;
        if (!hasRange(dataStart, compressedSize) || dataStart + compressedSize > view.getUint32(eocdOffset + 16, true)) {
            throw new Error(`Invalid ZIP archive: Entry data is out of bounds for ${name}`);
        }
        const compressed = bytes.subarray(dataStart, dataStart + compressedSize);
        let data;
        if (method === 0) {
            if (compressedSize !== uncompressedSize) throw new Error(`Invalid ZIP archive: Incorrect size for ${name}`);
            data = compressed.slice();
        } else {
            data = await inflate(compressed, uncompressedSize, name);
        }
        if (crc32(data) !== crc) throw new Error(`Invalid ZIP archive: CRC mismatch for ${name}`);
        files.set(name, data);
    }
    if (cdOffset !== cdEnd) throw new Error('Invalid ZIP archive: Central directory size mismatch.');
    return files;
}
