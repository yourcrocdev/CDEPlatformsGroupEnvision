// In-memory storage with the same revision rules as private Blob storage, for tests.
export function memoryIO() {
  const docs = new Map(), buffers = new Map(); let counter = 0;
  const io = {
    docs, buffers,
    read: async path => docs.has(path) ? { document: structuredClone(docs.get(path).doc), revision: docs.get(path).rev } : null,
    write: async (path, doc, revision) => {
      const current = docs.get(path);
      if (current && current.rev !== revision) throw Object.assign(new Error('precondition failed'), { name: 'BlobPreconditionFailedError' });
      if (!current && revision) throw Object.assign(new Error('precondition failed'), { name: 'BlobPreconditionFailedError' });
      const rev = 'r' + (++counter); docs.set(path, { doc: structuredClone(doc), rev }); return rev;
    },
    remove: async path => { docs.delete(path); buffers.delete(path); },
    readBuffer: async path => buffers.get(path) ?? null,
    writeBuffer: async (path, buffer) => { buffers.set(path, Buffer.from(buffer)); }
  };
  return io;
}
