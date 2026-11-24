import test from 'node:test';
import assert from 'node:assert/strict';
import { deflateRawSync } from 'node:zlib';
import { parseWordDocument, validateReviewComment } from './document-review.js';
function makeDocx() {
 const files={'[Content_Types].xml':'<Types/>','word/document.xml':'<w:document><w:body><w:p><w:r><w:t>Research protocol</w:t></w:r></w:p><w:p><w:r><w:t>Second paragraph</w:t></w:r></w:p></w:body></w:document>'};
 const localParts=[],centralParts=[];let offset=0;
 for(const [name,value] of Object.entries(files)){
  const n=Buffer.from(name),data=Buffer.from(value),compressed=deflateRawSync(data);
  const local=Buffer.alloc(30);local.writeUInt32LE(0x04034b50,0);local.writeUInt16LE(20,4);local.writeUInt16LE(8,8);local.writeUInt32LE(compressed.length,18);local.writeUInt32LE(data.length,22);local.writeUInt16LE(n.length,26);
  localParts.push(local,n,compressed);
  const central=Buffer.alloc(46);central.writeUInt32LE(0x02014b50,0);central.writeUInt16LE(20,4);central.writeUInt16LE(20,6);central.writeUInt16LE(8,10);central.writeUInt32LE(compressed.length,20);central.writeUInt32LE(data.length,24);central.writeUInt16LE(n.length,28);central.writeUInt32LE(offset,42);
  centralParts.push(central,n);offset+=local.length+n.length+compressed.length;
 }
 const central=Buffer.concat(centralParts),end=Buffer.alloc(22);end.writeUInt32LE(0x06054b50,0);end.writeUInt16LE(Object.keys(files).length,8);end.writeUInt16LE(Object.keys(files).length,10);end.writeUInt32LE(central.length,12);end.writeUInt32LE(offset,16);
 return Buffer.concat([...localParts,central,end]);
}
test('extracts paragraph text from a compressed Word document',()=>{
 const paragraphs=parseWordDocument(makeDocx());
 assert.deepEqual(paragraphs.map(p=>p.text),['Research protocol','Second paragraph']);
 assert.equal(paragraphs[0].id,'1');
});
test('rejects non-Word uploads',()=>assert.throws(()=>parseWordDocument(Buffer.alloc(200,'not a Word document ')),/valid ZIP/));

test('anchors reviewer comments to exact paragraph text and rejects stale selections',()=>{
 const paragraph={id:'p1',text:'Please review this passage carefully.'};
 const comment=validateReviewComment({paragraphId:'p1',quote:'this passage',start:14,end:26,body:'Could you clarify this?'},[paragraph]);
 assert.equal(comment.quote,'this passage');
 assert.equal(comment.kind,'comment');
 assert.throws(()=>validateReviewComment({paragraphId:'p1',quote:'wrong',start:0,end:5,body:'Comment'},[paragraph]),/could not be matched/);
});
