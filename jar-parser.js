/**
 * Pure JavaScript ZIP / JAR parser & MANIFEST.MF reader
 * Supports STORED (method 0) and DEFLATE (method 8) using native DecompressionStream.
 * Zero external dependencies.
 */

const JarParser = (() => {
  const decoder = new TextDecoder('utf-8');

  function readUint16(view, offset) {
    return view.getUint16(offset, true);
  }

  function readUint32(view, offset) {
    return view.getUint32(offset, true);
  }

  function findEndOfCentralDirectory(bytes) {
    const minOffset = Math.max(0, bytes.length - 65557);
    for (let i = bytes.length - 22; i >= minOffset; i--) {
      if (
        bytes[i] === 0x50 &&
        bytes[i + 1] === 0x4b &&
        bytes[i + 2] === 0x05 &&
        bytes[i + 3] === 0x06
      ) {
        return i;
      }
    }
    return -1;
  }

  async function inflateRaw(compressedBytes) {
    if (typeof DecompressionStream !== 'undefined') {
      const ds = new DecompressionStream('deflate-raw');
      const writer = ds.writable.getWriter();
      writer.write(compressedBytes);
      writer.close();
      const response = new Response(ds.readable);
      const buf = await response.arrayBuffer();
      return new Uint8Array(buf);
    }
    throw new Error('Trình duyệt không hỗ trợ DecompressionStream để giải nén tệp JAR.');
  }

  async function parseZipEntries(arrayBuffer) {
    const bytes = new Uint8Array(arrayBuffer);
    const view = new DataView(arrayBuffer);
    const eocdOffset = findEndOfCentralDirectory(bytes);

    if (eocdOffset === -1) {
      throw new Error('Tệp không phải định dạng ZIP/JAR hợp lệ.');
    }

    const totalEntries = readUint16(view, eocdOffset + 10);
    const centralDirOffset = readUint32(view, eocdOffset + 16);

    const entries = [];
    let ptr = centralDirOffset;

    for (let i = 0; i < totalEntries; i++) {
      if (ptr + 46 > bytes.length) break;
      const sig = readUint32(view, ptr);
      if (sig !== 0x02014b50) break;

      const compressionMethod = readUint16(view, ptr + 10);
      const compressedSize = readUint32(view, ptr + 20);
      const uncompressedSize = readUint32(view, ptr + 24);
      const nameLen = readUint16(view, ptr + 28);
      const extraLen = readUint16(view, ptr + 30);
      const commentLen = readUint16(view, ptr + 32);
      const localHeaderOffset = readUint32(view, ptr + 42);

      const nameBytes = bytes.subarray(ptr + 46, ptr + 46 + nameLen);
      const name = decoder.decode(nameBytes);

      entries.push({
        name,
        compressionMethod,
        compressedSize,
        uncompressedSize,
        localHeaderOffset,
        isDirectory: name.endsWith('/'),
      });

      ptr += 46 + nameLen + extraLen + commentLen;
    }

    async function extractBytes(entry) {
      if (entry.isDirectory) return new Uint8Array(0);
      const lh = entry.localHeaderOffset;
      if (lh + 30 > bytes.length) {
        throw new Error(`Lỗi cấu trúc ZIP ở mục: ${entry.name}`);
      }
      const sig = readUint32(view, lh);
      if (sig !== 0x04034b50) {
        throw new Error(`Local header không hợp lệ: ${entry.name}`);
      }
      const nameLen = readUint16(view, lh + 26);
      const extraLen = readUint16(view, lh + 28);
      const dataStart = lh + 30 + nameLen + extraLen;
      const dataEnd = dataStart + entry.compressedSize;
      const slice = bytes.subarray(dataStart, dataEnd);

      if (entry.compressionMethod === 0) {
        return slice.slice();
      }
      if (entry.compressionMethod === 8) {
        return await inflateRaw(slice);
      }
      throw new Error(`Phương thức nén không hỗ trợ (${entry.compressionMethod}) cho ${entry.name}`);
    }

    return { entries, extractBytes };
  }

  function parseManifest(text) {
    // Handle RFC 822 / JAR line continuations (lines starting with single space)
    const rawLines = text.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n');
    const lines = [];
    for (const line of rawLines) {
      if (line.startsWith(' ') && lines.length > 0) {
        lines[lines.length - 1] += line.slice(1);
      } else if (line.trim().length > 0) {
        lines.push(line);
      }
    }

    const map = {};
    for (const line of lines) {
      const idx = line.indexOf(':');
      if (idx > 0) {
        const key = line.slice(0, idx).trim();
        const val = line.slice(idx + 1).trim();
        map[key] = val;
      }
    }
    return map;
  }

  function parseMidletLine(line) {
    if (!line) return { name: '', icon: '', mainClass: '' };
    const parts = line.split(',').map((s) => s.trim());
    return {
      name: parts[0] || '',
      icon: (parts[1] || '').replace(/^\/+/, ''),
      mainClass: parts[2] || '',
    };
  }

  function mimeFromName(name) {
    const lower = name.toLowerCase();
    if (lower.endsWith('.png')) return 'image/png';
    if (lower.endsWith('.gif')) return 'image/gif';
    if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
    if (lower.endsWith('.bmp')) return 'image/bmp';
    if (lower.endsWith('.svg')) return 'image/svg+xml';
    return 'application/octet-stream';
  }

  function bytesToDataUrl(u8, mime) {
    let binary = '';
    const chunkSize = 0x8000;
    for (let i = 0; i < u8.length; i += chunkSize) {
      const chunk = u8.subarray(i, i + chunkSize);
      binary += String.fromCharCode.apply(null, chunk);
    }
    return `data:${mime};base64,${btoa(binary)}`;
  }

  function formatSize(bytes) {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  }

  async function parseJarFile(file) {
    const arrayBuffer = await file.arrayBuffer();
    const { entries, extractBytes } = await parseZipEntries(arrayBuffer);

    const manifestEntry = entries.find(
      (e) => e.name.toUpperCase() === 'META-INF/MANIFEST.MF'
    );

    let manifestText = '';
    let manifest = {};
    if (manifestEntry) {
      try {
        const mfBytes = await extractBytes(manifestEntry);
        manifestText = decoder.decode(mfBytes);
        manifest = parseManifest(manifestText);
      } catch (err) {
        manifestText = `Không thể đọc MANIFEST.MF: ${err.message}`;
      }
    }

    const midlet1 = parseMidletLine(manifest['MIDlet-1']);
    const name =
      manifest['MIDlet-Name'] ||
      midlet1.name ||
      file.name.replace(/\.(jar|jad)$/i, '');
    const vendor = manifest['MIDlet-Vendor'] || 'Không rõ nhà phát hành';
    const version = manifest['MIDlet-Version'] || '1.0';
    const profile = manifest['MicroEdition-Profile'] || 'MIDP-2.0';
    const configuration = manifest['MicroEdition-Configuration'] || 'CLDC-1.1';
    const mainClass = midlet1.mainClass || 'Không xác định';

    // Find icon
    let iconPath = (manifest['MIDlet-Icon'] || midlet1.icon || '').replace(/^\/+/, '');
    let iconDataUrl = '';
    if (iconPath) {
      const iconEntry = entries.find(
        (e) => e.name.toLowerCase() === iconPath.toLowerCase()
      );
      if (iconEntry) {
        try {
          const iconBytes = await extractBytes(iconEntry);
          iconDataUrl = bytesToDataUrl(iconBytes, mimeFromName(iconEntry.name));
        } catch (_) {
          // ignore icon decode error
        }
      }
    }

    // Categorize entries
    const classes = [];
    const images = [];
    const audio = [];
    const others = [];

    for (const e of entries) {
      if (e.isDirectory) continue;
      const lower = e.name.toLowerCase();
      if (lower.endsWith('.class')) {
        classes.push(e.name);
      } else if (/\.(png|gif|jpg|jpeg|bmp)$/.test(lower)) {
        images.push(e);
      } else if (/\.(mid|midi|wav|amr|mp3|ogg|mmf)$/.test(lower)) {
        audio.push(e.name);
      } else {
        others.push(e.name);
      }
    }

    // Extract preview sprites (up to 16 small/medium images to keep storage fast)
    const previewImages = [];
    const sortedImages = images.slice().sort((a, b) => a.uncompressedSize - b.uncompressedSize);
    for (const imgEntry of sortedImages.slice(0, 16)) {
      if (imgEntry.uncompressedSize > 512 * 1024) continue;
      try {
        const imgBytes = await extractBytes(imgEntry);
        const dataUrl = bytesToDataUrl(imgBytes, mimeFromName(imgEntry.name));
        if (!iconDataUrl && imgEntry.name.toLowerCase().includes('icon')) {
          iconDataUrl = dataUrl;
        }
        previewImages.push({
          name: imgEntry.name,
          size: imgEntry.uncompressedSize,
          dataUrl,
        });
      } catch (_) {
        // skip broken entry
      }
    }

    if (!iconDataUrl && previewImages.length > 0) {
      iconDataUrl = previewImages[0].dataUrl;
    }

    return {
      id: `jar_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      fileName: file.name,
      size: file.size,
      sizeFormatted: formatSize(file.size),
      addedAt: Date.now(),
      type: 'jar',
      name,
      vendor,
      version,
      profile,
      configuration,
      mainClass,
      iconDataUrl,
      manifest,
      manifestText,
      stats: {
        totalFiles: entries.filter((e) => !e.isDirectory).length,
        classCount: classes.length,
        imageCount: images.length,
        audioCount: audio.length,
      },
      classes: classes.slice(0, 120),
      audio: audio.slice(0, 40),
      previewImages,
    };
  }

  function parseJadText(text) {
    return parseManifest(text);
  }

  return {
    parseJarFile,
    parseJadText,
    formatSize,
  };
})();

/**
 * Simple IndexedDB wrapper for persisting imported JAR apps
 */
const JarStore = (() => {
  const DB_NAME = 'j2me_h5_library_db';
  const DB_VERSION = 1;
  const STORE_NAME = 'apps';
  let dbPromise = null;

  function openDb() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise((resolve, reject) => {
      if (!window.indexedDB) {
        reject(new Error('IndexedDB không khả dụng'));
        return;
      }
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = (ev) => {
        const db = ev.target.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: 'id' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    return dbPromise;
  }

  async function getAll() {
    try {
      const db = await openDb();
      return new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const store = tx.objectStore(STORE_NAME);
        const req = store.getAll();
        req.onsuccess = () => {
          const list = req.result || [];
          list.sort((a, b) => (b.addedAt || 0) - (a.addedAt || 0));
          resolve(list);
        };
        req.onerror = () => reject(req.error);
      });
    } catch (_) {
      return [];
    }
  }

  async function put(item) {
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const req = store.put(item);
      req.onsuccess = () => resolve(item);
      req.onerror = () => reject(req.error);
    });
  }

  async function remove(id) {
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const req = store.delete(id);
      req.onsuccess = () => resolve(true);
      req.onerror = () => reject(req.error);
    });
  }

  return { getAll, put, remove };
})();
