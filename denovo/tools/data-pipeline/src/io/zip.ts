import yauzl from 'yauzl';

/** Entry names in a zip, read from the central directory only (no extraction). */
export function listZipEntries(file: string): Promise<string[]> {
  return new Promise((resolve, reject) => {
    yauzl.open(file, { lazyEntries: true, autoClose: true }, (openError, zip) => {
      if (openError) return reject(openError);
      const names: string[] = [];
      zip.on('entry', (entry: yauzl.Entry) => {
        names.push(entry.fileName);
        zip.readEntry();
      });
      zip.on('end', () => resolve(names));
      zip.on('error', reject);
      zip.readEntry();
    });
  });
}

/** Read one entry (the first whose name matches) fully into memory. */
export function readZipEntry(file: string, pattern: RegExp): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    yauzl.open(file, { lazyEntries: true, autoClose: true }, (openError, zip) => {
      if (openError) return reject(openError);
      let found = false;
      zip.on('entry', (entry: yauzl.Entry) => {
        if (!pattern.test(entry.fileName)) return zip.readEntry();
        found = true;
        zip.openReadStream(entry, (streamError, stream) => {
          if (streamError) return reject(streamError);
          const chunks: Buffer[] = [];
          stream.on('data', (chunk: Buffer) => chunks.push(chunk));
          stream.on('error', reject);
          stream.on('end', () => {
            zip.close();
            resolve(Buffer.concat(chunks));
          });
        });
      });
      zip.on('end', () => {
        if (!found) reject(new Error(`${file}: no entry matching ${String(pattern)}`));
      });
      zip.on('error', reject);
      zip.readEntry();
    });
  });
}

/** Open one entry (the first whose name matches) as a stream, for files too large to hold as text. */
export function openZipEntry(file: string, pattern: RegExp): Promise<NodeJS.ReadableStream> {
  return new Promise((resolve, reject) => {
    yauzl.open(file, { lazyEntries: true, autoClose: true }, (openError, zip) => {
      if (openError) return reject(openError);
      let found = false;
      zip.on('entry', (entry: yauzl.Entry) => {
        if (!pattern.test(entry.fileName)) return zip.readEntry();
        found = true;
        zip.openReadStream(entry, (streamError, stream) => {
          if (streamError) return reject(streamError);
          stream.on('end', () => zip.close());
          resolve(stream);
        });
      });
      zip.on('end', () => {
        if (!found) reject(new Error(`${file}: no entry matching ${String(pattern)}`));
      });
      zip.on('error', reject);
      zip.readEntry();
    });
  });
}
