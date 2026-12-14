import test from 'node:test';
import assert from 'node:assert/strict';
import {
  generateSafeStorageFilename,
  inspectFileMagicBytes,
  inspectZipArchiveSafety,
  isSafeArchiveEntryPath,
  isSafePublicHttpUrl,
  sanitizeDownloadFilename,
  sanitizePlainRecord,
} from './fileSecurity';

/**
 * Helper to build a minimal valid ZIP byte buffer with custom Central Directory metadata
 * for testing Zip Bomb (ratio / uncompressed size / entry count) and Zip Slip defenses.
 */
function buildSyntheticZip(
  entries: Array<{
    name: string;
    localName?: string;
    compressedSize: number;
    uncompressedSize: number;
  }>
): Uint8Array {
  const encoder = new TextEncoder();
  const localParts: Uint8Array[] = [];
  const cdParts: Uint8Array[] = [];
  let localOffset = 0;

  for (const entry of entries) {
    const lfhNameBytes = encoder.encode(entry.localName ?? entry.name);
    const cdNameBytes = encoder.encode(entry.name);

    const lfh = new Uint8Array(30 + lfhNameBytes.length);
    const lfhView = new DataView(lfh.buffer);
    lfhView.setUint32(0, 0x04034b50, true);
    lfhView.setUint32(18, entry.compressedSize, true);
    lfhView.setUint32(22, entry.uncompressedSize, true);
    lfhView.setUint16(26, lfhNameBytes.length, true);
    lfh.set(lfhNameBytes, 30);
    localParts.push(lfh);

    const cd = new Uint8Array(46 + cdNameBytes.length);
    const cdView = new DataView(cd.buffer);
    cdView.setUint32(0, 0x02014b50, true);
    cdView.setUint32(20, entry.compressedSize, true);
    cdView.setUint32(24, entry.uncompressedSize, true);
    cdView.setUint16(28, cdNameBytes.length, true);
    cdView.setUint32(42, localOffset, true);
    cd.set(cdNameBytes, 46);
    cdParts.push(cd);

    localOffset += lfh.length;
  }

  const cdOffset = localOffset;
  const cdSize = cdParts.reduce((acc, p) => acc + p.length, 0);
  const eocd = new Uint8Array(22);
  const eocdView = new DataView(eocd.buffer);
  eocdView.setUint32(0, 0x06054b50, true);
  eocdView.setUint16(8, entries.length, true);
  eocdView.setUint16(10, entries.length, true);
  eocdView.setUint32(12, cdSize, true);
  eocdView.setUint32(16, cdOffset, true);

  const totalLen = localOffset + cdSize + eocd.length;
  const out = new Uint8Array(totalLen);
  let pos = 0;
  for (const p of localParts) {
    out.set(p, pos);
    pos += p.length;
  }
  for (const p of cdParts) {
    out.set(p, pos);
    pos += p.length;
  }
  out.set(eocd, pos);
  return out;
}

test('inspectFileMagicBytes accepts legitimate binary signatures and rejects disguised executables/HTML', () => {
  const validPdf = new TextEncoder().encode('%PDF-1.7\n1 0 obj');
  assert.equal(inspectFileMagicBytes(validPdf, 'pdf').valid, true);

  const validPng = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00]);
  assert.equal(inspectFileMagicBytes(validPng, 'png').valid, true);

  const validJpg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);
  assert.equal(inspectFileMagicBytes(validJpg, 'jpg').valid, true);

  const validWebp = new Uint8Array([
    0x52, 0x49, 0x46, 0x46, 0x24, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50,
  ]);
  assert.equal(inspectFileMagicBytes(validWebp, 'webp').valid, true);

  const validOle2 = new Uint8Array([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]);
  assert.equal(inspectFileMagicBytes(validOle2, 'xls').valid, true);

  // Disguised Windows PE executable renamed to .png or .pdf or .csv
  const peExe = new Uint8Array([0x4d, 0x5a, 0x90, 0x00, 0x03, 0x00, 0x00, 0x00]);
  assert.equal(inspectFileMagicBytes(peExe, 'png').valid, false);
  assert.equal(inspectFileMagicBytes(peExe, 'pdf').valid, false);
  assert.equal(inspectFileMagicBytes(peExe, 'csv').valid, false);

  // Disguised HTML/XSS renamed to .txt or .csv
  const htmlPayload = new TextEncoder().encode('<html><script>alert(1)</script></html>');
  assert.equal(inspectFileMagicBytes(htmlPayload, 'txt').valid, false);
  assert.equal(inspectFileMagicBytes(htmlPayload, 'csv').valid, false);

  // Legitimate CSV with semicolon delimiter
  const validCsv = new TextEncoder().encode('ID;Tipo;Titulo\n1;Etapa;Planejamento\n');
  assert.equal(inspectFileMagicBytes(validCsv, 'csv').valid, true);
});

test('inspectZipArchiveSafety allows safe archives and blocks Zip Slip and Zip Bombs', () => {
  const safeZip = buildSyntheticZip([
    { name: 'xl/workbook.xml', compressedSize: 500, uncompressedSize: 2000 },
    { name: 'xl/worksheets/sheet1.xml', compressedSize: 1200, uncompressedSize: 9000 },
  ]);
  const safeRes = inspectZipArchiveSafety(safeZip);
  assert.equal(safeRes.valid, true);
  assert.equal(safeRes.entryCount, 2);

  // Zip Slip via Central Directory traversal
  const zipSlipCd = buildSyntheticZip([
    { name: '../../etc/passwd', compressedSize: 100, uncompressedSize: 200 },
  ]);
  assert.equal(inspectZipArchiveSafety(zipSlipCd).valid, false);

  // Zip Slip via mismatched Local File Header
  const zipSlipLfh = buildSyntheticZip([
    {
      name: 'safe.txt',
      localName: '..\\..\\Windows\\win.ini',
      compressedSize: 100,
      uncompressedSize: 200,
    },
  ]);
  assert.equal(inspectZipArchiveSafety(zipSlipLfh).valid, false);

  // Zip Bomb via extreme compression ratio (500:1 > 100:1)
  const ratioBomb = buildSyntheticZip([
    { name: 'bomb.xml', compressedSize: 1000, uncompressedSize: 500_000 },
  ]);
  assert.equal(inspectZipArchiveSafety(ratioBomb).valid, false);

  // Zip Bomb via total uncompressed size exceeding limit
  const sizeBomb = buildSyntheticZip([
    { name: 'huge1.xml', compressedSize: 1_500_000, uncompressedSize: 15_000_000 },
    { name: 'huge2.xml', compressedSize: 1_500_000, uncompressedSize: 15_000_000 },
  ]);
  assert.equal(
    inspectZipArchiveSafety(sizeBomb, { maxTotalUncompressedBytes: 20 * 1024 * 1024 }).valid,
    false
  );

  // Zip Bomb via excessive entry count
  const manyEntries = Array.from({ length: 12 }, (_, idx) => ({
    name: `file_${idx}.txt`,
    compressedSize: 10,
    uncompressedSize: 20,
  }));
  assert.equal(
    inspectZipArchiveSafety(buildSyntheticZip(manyEntries), { maxEntries: 10 }).valid,
    false
  );

  // Direct path traversal helper checks
  assert.equal(isSafeArchiveEntryPath('folder/file.xml'), true);
  assert.equal(isSafeArchiveEntryPath('/etc/passwd'), false);
  assert.equal(isSafeArchiveEntryPath('C:\\boot.ini'), false);
  assert.equal(isSafeArchiveEntryPath('a/../../b.txt'), false);
});

test('generateSafeStorageFilename and sanitizeDownloadFilename eliminate Path Traversal', () => {
  const generated = generateSafeStorageFilename('PDF');
  assert.match(generated, /^[a-f0-9-]{36}\.pdf$/i);

  assert.equal(sanitizeDownloadFilename('../../etc/passwd'), 'passwd');
  assert.equal(sanitizeDownloadFilename('..\\..\\secret<script>.pdf'), 'secret_script_.pdf');
  assert.equal(sanitizeDownloadFilename('...'), 'anexo.bin');
});

test('sanitizePlainRecord strips prototype pollution keys', () => {
  const malicious = JSON.parse('{"__proto__":{"polluted":true},"constructor":{"bad":1},"safe":"ok"}');
  const clean = sanitizePlainRecord<unknown>(malicious, 10);
  assert.equal(clean.safe, 'ok');
  assert.equal(Object.prototype.hasOwnProperty.call(clean, '__proto__'), false);
  assert.equal(Object.prototype.hasOwnProperty.call(clean, 'constructor'), false);
  assert.equal(({} as Record<string, unknown>).polluted, undefined);
});

test('isSafePublicHttpUrl blocks SSRF private/loopback/metadata IPs and credentials', () => {
  assert.equal(isSafePublicHttpUrl('https://app.example.com/projects'), true);
  assert.equal(isSafePublicHttpUrl('http://app.example.com', { allowHttp: false }), false);
  assert.equal(isSafePublicHttpUrl('https://user:pass@app.example.com'), false);
  assert.equal(isSafePublicHttpUrl('https://127.0.0.1/admin'), false);
  assert.equal(isSafePublicHttpUrl('https://localhost:3000'), false);
  assert.equal(isSafePublicHttpUrl('https://169.254.169.254/latest/meta-data/'), false);
  assert.equal(isSafePublicHttpUrl('https://metadata.google.internal/computeMetadata/v1/'), false);
  assert.equal(isSafePublicHttpUrl('https://10.0.0.5/internal'), false);
  assert.equal(isSafePublicHttpUrl('https://172.16.0.10/internal'), false);
  assert.equal(isSafePublicHttpUrl('https://192.168.1.1/router'), false);
  assert.equal(isSafePublicHttpUrl('https://[::1]/'), false);
  assert.equal(isSafePublicHttpUrl('https://[::ffff:169.254.169.254]/'), false);
  assert.equal(isSafePublicHttpUrl('javascript:alert(1)'), false);
});
