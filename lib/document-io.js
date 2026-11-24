import { readPrivate, writePrivate, readPrivateBuffer, writePrivateBuffer, deletePrivate } from './cloud-storage.js';
import { renderDocxToHtml } from './docx-render.js';
import { paths } from './document-service.js';
// Storage used by every document route: private Blob for JSON, Word files and rendered views.
export const documentIO = {
  read: readPrivate, write: writePrivate, remove: deletePrivate, readBuffer: readPrivateBuffer, writeBuffer: writePrivateBuffer,
  render: async (owner, id, versionId, buffer) => { const path = paths.render(owner, id, versionId); await writePrivate(path, await renderDocxToHtml(buffer)); return path; }
};
