import { storageRevision } from './revision.js';
import { get, put, list, del } from '@vercel/blob';
export function assertStorage() { if (!process.env.BLOB_READ_WRITE_TOKEN && !process.env.BLOB_STORE_ID) throw Object.assign(new Error('Cloud storage is not connected.'),{status:503}); }
export async function readPrivate(path) {
  assertStorage();
  const result = await get(path,{access:'private',useCache:false});
  if (!result) return null;
  return {document:await new Response(result.stream).json(),revision:storageRevision(result.blob.etag)};
}
export async function writePrivate(path,document,revision) {
  assertStorage();
  const result = await put(path,JSON.stringify(document),{access:'private',contentType:'application/json',addRandomSuffix:false,allowOverwrite:Boolean(revision),...(revision?{ifMatch:revision}:{})});
  return result.etag;
}
export async function deletePrivate(path) { assertStorage(); await del(path); }
export async function listInterviews(userId,cursor) {
  assertStorage();
  return list({prefix:`owners/${userId}/interviews/`,limit:20,...(cursor?{cursor}:{})});
}
export async function listDrafts(userId,cursor){assertStorage();return list({prefix:`owners/${userId}/drafts/`,limit:20,...(cursor?{cursor}:{})});}

export async function readPrivateBuffer(path) {
  assertStorage();
  const result = await get(path,{access:'private',useCache:false});
  if (!result) return null;
  return Buffer.from(await new Response(result.stream).arrayBuffer());
}
export async function writePrivateBuffer(path,buffer,contentType) {
  assertStorage();
  await put(path,buffer,{access:'private',contentType,addRandomSuffix:false,allowOverwrite:false});
}
