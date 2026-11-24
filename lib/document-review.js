import { inflateRawSync } from 'node:zlib';
import { randomUUID } from 'node:crypto';
const fail=(message,status=400)=>Object.assign(new Error(message),{status});
export function zipEntries(buffer){
 const min=Math.max(0,buffer.length-65557);let eocd=-1;
 for(let i=buffer.length-22;i>=min;i--)if(buffer.readUInt32LE(i)===0x06054b50){eocd=i;break;}
 if(eocd<0)throw fail('The Word file is not a valid ZIP document.');
 const count=buffer.readUInt16LE(eocd+10),offset=buffer.readUInt32LE(eocd+16);
 if(count>5000)throw fail('The Word file contains too many package entries.');
 const entries=new Map();let p=offset,total=0;
 for(let i=0;i<count;i++){
  if(p+46>buffer.length||buffer.readUInt32LE(p)!==0x02014b50)throw fail('The Word file package is damaged.');
  const method=buffer.readUInt16LE(p+10),compressed=buffer.readUInt32LE(p+20),size=buffer.readUInt32LE(p+24),nameLength=buffer.readUInt16LE(p+28),extra=buffer.readUInt16LE(p+30),comment=buffer.readUInt16LE(p+32),local=buffer.readUInt32LE(p+42);
  const name=buffer.toString('utf8',p+46,p+46+nameLength);p+=46+nameLength+extra+comment;
  if(name.startsWith('/')||name.split('/').includes('..'))throw fail('Unsafe package path.');
  if(size>40*1024*1024||compressed>12*1024*1024)throw fail('The Word file contains an oversized package entry.',413);
  if(size>1024*1024&&compressed>0&&size/compressed>250)throw fail('The Word file contains a suspiciously compressed entry.',413);
  total+=size;if(total>120*1024*1024)throw fail('The Word file expands to too much data.',413);
  entries.set(name,{method,compressed,size,local});
 }
 return entries;
}
export function entryData(buffer,e){
 const p=e.local;if(p+30>buffer.length||buffer.readUInt32LE(p)!==0x04034b50)throw fail('The Word file package is damaged.');
 const start=p+30+buffer.readUInt16LE(p+26)+buffer.readUInt16LE(p+28),raw=buffer.subarray(start,start+e.compressed);
 if(raw.length!==e.compressed)throw fail('The Word file package is truncated.');
 let output;if(e.method===0)output=raw;else if(e.method===8)output=inflateRawSync(raw,{maxOutputLength:40*1024*1024});else throw fail('Unsupported Word compression method.');
 if(output.length!==e.size)throw fail('The Word file package has an invalid entry size.');
 return output;
}
const decode=s=>s.replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&quot;/g,'"').replace(/&apos;/g,"'").replace(/&amp;/g,'&');
export function parseWordDocument(buffer){
 if(!Buffer.isBuffer(buffer)||buffer.length<100||buffer.length>12*1024*1024)throw fail('Upload a Word document smaller than 12 MB.',413);
 const entries=zipEntries(buffer);
 if(!entries.has('[Content_Types].xml')||!entries.has('word/document.xml'))throw fail('This file is not a supported .docx document.');
 for(const name of entries.keys())if(/vbaProject\.bin$/i.test(name))throw fail('Macro-enabled documents are not accepted.');
 const xml=entryData(buffer,entries.get('word/document.xml')).toString('utf8'),out=[];
 for(const m of xml.matchAll(/<w:p(?:\s[^>]*)?>([\s\S]*?)<\/w:p>/g)){
  const text=decode([...m[1].matchAll(/<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>/g)].map(x=>x[1]).join(''));
  if(text.trim())out.push({id:String(out.length+1),text});
 }
 if(!out.length)throw fail('No readable document text was found.');
 return out;
}
export function documentId(value){if(typeof value!=='string'||!/^[0-9a-f-]{36}$/i.test(value))throw fail('Invalid document ID.');return value;}

export function validateReviewComment(input,paragraphs){
 if(!input||typeof input!=='object'||Array.isArray(input))throw fail('Invalid comment.');
 const paragraph=paragraphs.find(p=>p.id===input.paragraphId);if(!paragraph)throw fail('The selected text belongs to an older document version.',409);
 const quote=String(input.quote||''),start=Number(input.start),end=Number(input.end);
 if(!quote||quote.length>2000||!Number.isInteger(start)||!Number.isInteger(end)||start<0||end<=start||end>paragraph.text.length||paragraph.text.slice(start,end)!==quote)throw fail('The selected text could not be matched to this document.',409);
 const body=String(input.body||'').trim();if(!body||body.length>5000)throw fail('Enter a comment of up to 5,000 characters.');
 return {id:randomUUID(),paragraphId:paragraph.id,quote,prefix:paragraph.text.slice(Math.max(0,start-40),start),suffix:paragraph.text.slice(end,end+40),start,end,body,kind:input.kind==='change'?'change':'comment',status:'open',createdAt:new Date().toISOString()};
}
