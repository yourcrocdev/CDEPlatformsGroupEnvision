'use client';
import {useCallback,useEffect,useMemo,useRef,useState} from 'react';
import { brand as siteBrand } from '../../epq-survey-studio/src/brand.js';
const KINDS=[['comment','Comment'],['replace','Replace text'],['insert','Insert after the passage'],['delete','Delete the passage']];
const LABEL={comment:'Comment',replace:'Replace',insert:'Insert after',delete:'Delete'};
const STATUS={open:'Open',accepted:'Accepted',rejected:'Declined',resolved:'Resolved',applied:'Applied','needs-reanchor':'Needs attention',pending:'Awaiting review',stale:'Out of date'};
// The review token lives in the URL fragment so it is never sent to a server or logged. Older links used ?token=.
const readToken=()=>new URLSearchParams(window.location.hash.slice(1)).get('token')||new URLSearchParams(window.location.search).get('token')||'';
const when=value=>value?new Date(value).toLocaleString('en-GB'):'';
function segments(text,notes){
 const usable=notes.filter(n=>['open','accepted','needs-reanchor'].includes(n.status)&&text.slice(n.start,n.end)===n.quote).sort((a,b)=>a.start-b.start);
 const out=[];let at=0;
 for(const n of usable){if(n.start<at)continue;if(n.start>at)out.push({text:text.slice(at,n.start)});out.push({text:text.slice(n.start,n.end),note:n});at=n.end;}
 if(at<text.length)out.push({text:text.slice(at)});
 return out.length?out:[{text}];
}
export default function DocumentReviewer(){
 const [token,setToken]=useState(''),[doc,setDoc]=useState(null),[error,setError]=useState(''),[notice,setNotice]=useState(''),[busy,setBusy]=useState(false);
 const [selection,setSelection]=useState(null),[kind,setKind]=useState('comment'),[replacement,setReplacement]=useState(''),[comment,setComment]=useState('');
 const [paragraphs,setParagraphs]=useState([]),[tab,setTab]=useState('text'),[formatted,setFormatted]=useState(null),[replies,setReplies]=useState({});
 const versionRef=useRef('');
 const headers=useMemo(()=>({'x-review-token':token}),[token]);
 const load=useCallback(async value=>{
  const response=await fetch('/api/document-review',{headers:{'x-review-token':value},cache:'no-store'}),body=await response.json();
  if(!response.ok)throw new Error(body.error||'This review link is unavailable.');
  setDoc(body.document);
  if(versionRef.current!==body.document.versionId){versionRef.current=body.document.versionId;setParagraphs(body.document.paragraphs);setFormatted(null);}
 },[]);
 useEffect(()=>{const value=readToken();setToken(value);if(!value){setError('This review link is incomplete.');return;}load(value).catch(e=>setError(e.message));},[load]);
 useEffect(()=>{
  if(tab!=='formatted'||formatted||!doc?.hasFormatted)return;
  fetch('/api/document-review?part=formatted',{headers,cache:'no-store'}).then(async r=>{const b=await r.json();if(!r.ok)throw new Error(b.error);setFormatted(b);}).catch(()=>setFormatted({html:'<p>The formatted view is unavailable. Use the text view.</p>'}));
 },[tab,formatted,doc,headers]);
 async function send(payload,success){
  setBusy(true);setError('');setNotice('');
  try{
   const response=await fetch('/api/document-review',{method:'POST',headers:{'Content-Type':'application/json','x-review-token':token},body:JSON.stringify({versionId:doc.versionId,...payload})}),body=await response.json();
   if(!response.ok)throw new Error(body.error||'Your review could not be submitted.');
   setNotice(success);await load(token);return true;
  }catch(e){setError(e.message);return false;}finally{setBusy(false);}
 }
 function selectText(){
  const sel=window.getSelection();if(!sel||sel.isCollapsed||!sel.rangeCount)return;
  const range=sel.getRangeAt(0),host=node=>(node.nodeType===1?node:node.parentElement)?.closest('[data-paragraph-id]');
  const paragraph=host(range.startContainer);if(!paragraph||paragraph!==host(range.endContainer))return;
  const quote=sel.toString();if(!quote.trim())return;
  const before=document.createRange();before.selectNodeContents(paragraph);before.setEnd(range.startContainer,range.startOffset);
  const start=before.toString().length;
  setSelection({paragraphId:paragraph.dataset.paragraphId,quote,start,end:start+quote.length});
 }
 async function annotate(){
  const ok=await send({action:'annotate',...selection,kind,replacement,body:comment},'Your '+(kind==='comment'?'comment':'suggestion')+' was saved.');
  if(ok){setSelection(null);setComment('');setReplacement('');setKind('comment');}
 }
 async function download(){
  setBusy(true);setError('');
  try{
   const response=await fetch('/api/document-review/export',{headers,cache:'no-store'});
   if(!response.ok)throw new Error((await response.json()).error||'The document could not be downloaded.');
   const url=URL.createObjectURL(await response.blob()),link=window.document.createElement('a');link.href=url;link.download=(doc.title||'document').replace(/\.docx$/i,'')+'-review.docx';link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  }catch(e){setError(e.message);}finally{setBusy(false);}
 }
 const brand=<header className="document-review-brand"><img src={siteBrand.logo} alt={siteBrand.logoAlt}/><span>Document review</span></header>;
 if(!doc)return <main className="document-review-page">{brand}<section className="panel">{error||'Loading document review…'}</section></main>;
 const edit=doc.mode==='edit',byParagraph=id=>doc.comments.filter(c=>c.paragraphId===id);
 const needsReplacement=kind==='replace'||kind==='insert';
 const canSubmit=!busy&&selection&&(kind==='comment'?comment.trim():kind==='delete'?true:replacement.trim());
 return <main className="document-review-page">{brand}
 <section className="document-review-content"><div className="eyebrow">{siteBrand.product.toUpperCase()} · SECURE REVIEW</div><h1>{doc.title}</h1>
 <p className="muted">{edit?'You can edit the text below and submit it as a proposed revision, and add comments on passages. ':'You can comment on passages and suggest replacements, insertions or deletions. '}The researcher's original document is never changed by your review. This link expires {when(doc.expiresAt)}.</p>
 <div className="review-toolbar"><nav className="document-tabs" aria-label="Views"><button type="button" className={tab==='text'?'active':''} onClick={()=>setTab('text')}>{edit?'Edit and comment':'Review'}</button>{doc.hasFormatted?<button type="button" className={tab==='formatted'?'active':''} onClick={()=>setTab('formatted')}>Formatted view</button>:null}<button type="button" className={tab==='mine'?'active':''} onClick={()=>setTab('mine')}>Your comments ({doc.comments.length})</button></nav><button className="button" type="button" disabled={busy} onClick={download}>Download watermarked copy</button></div>
 {tab==='formatted'?(formatted?<iframe className="document-formatted" sandbox="" title="Formatted document" srcDoc={'<!doctype html><meta charset="utf-8"><style>body{font:15px/1.6 Georgia,serif;margin:20px;color:#1f2a24}table{border-collapse:collapse}td,th{border:1px solid #ccd5ce;padding:4px 8px}img{max-width:100%}</style>'+formatted.html}/>:<p className="muted">Loading the formatted view…</p>):null}
 {tab==='text'?<>
  <div className="review-instruction">{edit?'Edit paragraphs directly. To comment on a passage, select it in the read-only copy below.':'Select text in the document, choose what you would like to do, then save it.'}</div>
  {edit?<div className="review-document review-edit">{paragraphs.map((p,i)=><label key={p.id}>Paragraph {i+1}<textarea value={p.text} rows={Math.max(3,Math.ceil(p.text.length/90))} onChange={e=>setParagraphs(old=>old.map((x,j)=>j===i?{...x,text:e.target.value}:x))}/></label>)}</div>:null}
  <div className="review-document" aria-label="Document text">{doc.paragraphs.map(p=><p key={p.id} data-paragraph-id={p.id} onMouseUp={selectText} onKeyUp={selectText}>{segments(p.text,byParagraph(p.id)).map((s,i)=>s.note?<mark key={i} title={LABEL[s.note.kind]+(s.note.body?': '+s.note.body:'')}>{s.text}</mark>:<span key={i}>{s.text}</span>)}</p>)}</div>
  <section className="review-response"><h2>New {kind==='comment'?'comment':'suggestion'}</h2>
   {selection?<p className="review-selected-text">Selected: “{selection.quote}”</p>:<p className="muted small">Select a passage above first.</p>}
   <label>What would you like to do?<select value={kind} onChange={e=>setKind(e.target.value)}>{KINDS.filter(([k])=>!edit||k==='comment').map(([k,l])=><option key={k} value={k}>{l}</option>)}</select></label>
   {needsReplacement?<label>{kind==='insert'?'Text to insert after the passage':'Replacement text'}<textarea value={replacement} onChange={e=>setReplacement(e.target.value)} rows={3} maxLength={5000}/></label>:null}
   <label>{kind==='comment'?'Comment':'Reason (optional)'}<textarea value={comment} onChange={e=>setComment(e.target.value)} rows={3} maxLength={5000}/></label>
   <button className="button primary" disabled={!canSubmit} onClick={annotate}>Save {kind==='comment'?'comment':'suggestion'}</button></section>
  {edit?<div className="record-actions"><button className="button primary" disabled={busy} onClick={()=>send({paragraphs},'Your proposed revision was submitted for the researcher to review.')}>Submit proposed revision</button></div>:null}
 </>:null}
 {tab==='mine'?<section>{doc.comments.length?doc.comments.map(c=><article className="document-review-record" key={c.id}><p><span className={'status-badge status-'+c.status}>{STATUS[c.status]??c.status}</span> <strong>{LABEL[c.kind]??c.kind}</strong> <span className="muted small">{when(c.createdAt)}</span></p><blockquote>{c.quote}</blockquote>{c.replacement?<p className="suggested-text">{c.replacement}</p>:null}{c.body?<p>{c.body}</p>:null}{c.status==='needs-reanchor'?<p className="document-error">The text changed after this was written, so the researcher will need to look at it again.</p>:null}
  {(c.replies??[]).length?<ul className="thread">{c.replies.map(r=><li key={r.id}><strong>{r.role==='researcher'?'Researcher':'You'}</strong> <span className="muted small">{when(r.createdAt)}</span><br/>{r.body}</li>)}</ul>:null}
  {c.status!=='applied'?<div className="reply-row"><input value={replies[c.id]??''} maxLength={3000} placeholder="Reply" onChange={e=>setReplies(r=>({...r,[c.id]:e.target.value}))}/><button className="button" disabled={busy||!(replies[c.id]??'').trim()} onClick={async()=>{if(await send({action:'reply',annotationId:c.id,body:replies[c.id]},'Reply sent.'))setReplies(r=>({...r,[c.id]:''}));}}>Reply</button></div>:null}</article>):<p className="empty-state">You have not added any comments yet.</p>}
  {doc.proposals.length?<p className="muted small">Proposed revisions submitted: {doc.proposals.map(p=>(STATUS[p.status]??p.status)).join(', ')}.</p>:null}</section>:null}
 <div className="record-actions"><button className="button" disabled={busy} onClick={()=>send({action:'finish'},'Thank you. The researcher has been told your review is complete. You can keep adding comments until the link expires.')}>Finish review</button></div>
 {notice?<p className="document-review-status" role="status">{notice}</p>:null}{error?<p className="document-error" role="alert">{error}</p>:null}
 <footer className="document-review-watermark">{doc.watermark?.text}</footer></section></main>;
}
