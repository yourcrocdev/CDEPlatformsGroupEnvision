'use client';
import {useEffect,useState} from 'react';
export default function DocumentReviewer(){
 const [token,setToken]=useState(''),[document,setDocument]=useState(null),[error,setError]=useState(''),[busy,setBusy]=useState(false),[selection,setSelection]=useState(null),[comment,setComment]=useState(''),[paragraphs,setParagraphs]=useState([]);
 useEffect(()=>{const value=new URLSearchParams(window.location.search).get('token')||'';setToken(value);if(!value){setError('This review link is incomplete.');return;}fetch('/api/document-review?token='+encodeURIComponent(value),{cache:'no-store'}).then(async r=>{const b=await r.json();if(!r.ok)throw new Error(b.error||'This review link is unavailable.');setDocument(b.document);setParagraphs(b.document.paragraphs);}).catch(e=>setError(e.message));},[]);
 function selectText(event){
  const selection=window.getSelection();if(!selection||selection.isCollapsed)return;
  const range=selection.getRangeAt(0),node=range.startContainer,endNode=range.endContainer;
  const element=node.nodeType===1?node:node.parentElement,paragraph=element?.closest('[data-paragraph-id]');
  if(!paragraph||node!==endNode||node.nodeType!==3)return;
  const quote=selection.toString();if(!quote.trim())return;
  setSelection({paragraphId:paragraph.dataset.paragraphId,quote,start:range.startOffset,end:range.endOffset});
 }
 async function submit(payload){
  setBusy(true);setError('');
  try{const response=await fetch('/api/document-review',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({token,versionId:document.versionId,...payload})}),body=await response.json();if(!response.ok)throw new Error(body.error||'Your review could not be submitted.');setError('Your review has been submitted. Thank you.');setSelection(null);setComment('');}
  catch(e){setError(e.message);}finally{setBusy(false);}
 }
 if(!document)return <main className="document-review-page"><header className="document-review-brand"><img src="/assets/cde-brand.png" alt="CDE Platforms Group"/></header><section className="panel">{error||'Loading document review…'}</section></main>;
 return <main className="document-review-page"><header className="document-review-brand"><img src="/assets/cde-brand.png" alt="CDE Platforms Group"/><span>Document review</span></header>
 <section className="document-review-content"><div className="eyebrow">CDE ENVISION · SECURE REVIEW</div><h1>{document.title}</h1><p className="muted">You have been invited to {document.mode==='edit'?'propose edits to this document':'suggest changes and leave comments'}. The original document will not be overwritten.</p>
 {document.mode==='suggest'?<><div className="review-instruction">Select text in the document to anchor a comment or change request.</div><div className="review-document">{document.paragraphs.map(p=><p key={p.id} data-paragraph-id={p.id} onMouseUp={selectText}>{p.text}</p>)}</div>
 <section className="review-response"><h2>New comment</h2>{selection?<p className="review-selected-text">Selected text: “{selection.quote}”</p>:<p className="muted small">Select a passage above first.</p>}<label>Comment or requested change<textarea value={comment} onChange={e=>setComment(e.target.value)} rows={4} maxLength={5000}/></label><button className="button primary" disabled={busy||!selection||!comment.trim()} onClick={()=>submit({...selection,body:comment,kind:'change'})}>Submit comment</button></section></>:<><div className="review-instruction">Edit the text below. Your submission will be saved as a proposed revision for the researcher to review.</div><div className="review-document review-edit">{paragraphs.map((p,i)=><label key={p.id}>Paragraph {i+1}<textarea value={p.text} rows={Math.max(3,Math.ceil(p.text.length/90))} onChange={e=>setParagraphs(old=>old.map((x,j)=>j===i?{...x,text:e.target.value}:x))}/></label>)}</div><button className="button primary" disabled={busy} onClick={()=>submit({paragraphs})}>Submit proposed revision</button></>}
 {error?<p className="document-review-status" role="status">{error}</p>:null}
 <footer className="document-review-watermark">{document.watermark?.text}</footer></section></main>;
}
