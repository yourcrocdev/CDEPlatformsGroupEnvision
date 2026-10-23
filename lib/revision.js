export function storageRevision(value) { return typeof value==='string' ? value.replace(/^W\//,'') : value; }
