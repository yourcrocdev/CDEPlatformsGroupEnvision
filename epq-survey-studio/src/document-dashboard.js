const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const DEFAULT = 'CDESYNC-SHARED-({DATETIME})-{ROLE}';
export function documentDashboard({ render, status }) {
  const state = { documents: [], selected: null, detail: null, busy: false, error: '', watermark: { enabled: true, template: DEFAULT } };
  const button = (action,label,disabled=false) => '<button class="button" type="button" data-document-action="'+esc(action)+'" '+(disabled?'disabled':'')+'>'+esc(label)+'</button>';
  function markup() {
    let html='<div class="page-heading"><h1>Documents</h1><p>Store Word documents privately, review their content and control the sharing watermark shown to authorised viewers.</p></div>';
    html+='<section class="panel document-upload"><div class="section-heading"><h2>Document library</h2><span class="muted small">'+state.documents.length+' documents</span></div><form id="document-upload-form"><label>Upload a Word document (.docx)<input type="file" name="file" accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document" required></label><button class="button primary" type="submit" '+(state.busy?'disabled':'')+'>Upload document</button><p class="muted small">Maximum file size: 12 MB. Documents are stored privately in your CDE Envision workspace.</p></form>';
    if(state.error)html+='<p class="document-error" role="alert">'+esc(state.error)+'</p>';
    if(state.documents.length)html+='<div class="document-list">'+state.documents.map(item=>'<button class="document-list-item '+(state.selected===item.id?'active':'')+'" type="button" data-document-open="'+esc(item.id)+'"><span><strong>'+esc(item.title)+'</strong><small>'+esc(item.filename)+' · '+Number(item.paragraphCount||0)+' paragraphs</small></span><span class="muted small">'+esc(item.reviewStatus||'Private')+'</span></button>').join('')+'</div>';
    else html+='<p class="empty-state">No documents have been uploaded yet.</p>';
    html+='</section>';
    if(state.detail){
      const d=state.detail;
      html+='<section class="panel document-settings"><div class="section-heading"><div><div class="eyebrow">DOCUMENT</div><h2>'+esc(d.title)+'</h2></div>'+button('refresh','Refresh')+'</div>';
      html+='<div class="document-watermark-settings"><div class="section-heading"><h3>Sharing watermark</h3><label class="inline-check"><input type="checkbox" id="document-watermark-enabled" '+(state.watermark.enabled?'checked':'')+'> Enable watermark</label></div>';
      html+='<label>Footer template<input id="document-watermark-template" maxlength="180" value="'+esc(state.watermark.template)+'" '+(state.watermark.enabled?'':'disabled')+'></label>';
      html+='<p class="muted small">Placeholders: <code>{DATETIME}</code>, <code>{DATE}</code>, <code>{TIME}</code>, <code>{ROLE}</code>, <code>{DOCUMENT}</code>, <code>{REVIEWER}</code>. Date and time are generated when viewed.</p>';
      html+='<div class="watermark-preview"><label>Preview role<select id="document-watermark-role"><option value="RESEARCHER">Researcher</option><option value="REVIEWER">Reviewer</option><option value="EDITOR">Editor</option></select></label><span class="eyebrow">PREVIEW</span><strong id="document-watermark-preview">'+esc(d.watermarkPreview?.text||'')+'</strong></div>'+button('save-watermark','Save watermark',state.busy)+'</div>';
      html+='<details class="document-invite"><summary>Invite a reviewer</summary><form id="document-invitation-form"><label>Reviewer email<input name="email" type="email" required maxlength="254" placeholder="reviewer@example.com"></label><label>Reviewer name (optional)<input name="reviewerName" maxlength="120" placeholder="Reviewer name"></label><div class="form-grid"><label>Review permission<select name="mode"><option value="suggest">Suggest changes and comment</option><option value="edit">Direct editing (proposed revision)</option></select></label><label>Link expiry<select name="days"><option value="7">7 days</option><option value="14" selected>14 days</option><option value="30">30 days</option></select></label></div><h3>Customise invitation email</h3><label>Subject<input name="subject" maxlength="180" value="Document review requested: {DOCUMENT}"></label><label>Heading<input name="heading" maxlength="180" value="You have been invited to review a document"></label><label>Message<textarea name="message" rows="3">Please review the document using the secure link below.</textarea></label><label>Button text<input name="button" maxlength="80" value="Open document review"></label><label>Footer<textarea name="footer" rows="2">This link is private and intended only for the invited reviewer.</textarea></label><p class="muted small">Placeholders: {DOCUMENT}, {REVIEWER}, {ROLE}, {EXPIRES}. The invitation contains a private, expiring link.</p><button class="button primary" type="submit">Send invitation</button></form></details>';
      if((d.invitations||[]).length)html+='<div class="document-invitations"><h3>Review invitations</h3><div class="table-wrap"><table><thead><tr><th>Reviewer</th><th>Permission</th><th>Status</th><th>Expires</th></tr></thead><tbody>'+d.invitations.map(i=>'<tr><td>'+esc(i.email)+'</td><td>'+esc(i.mode==='edit'?'Direct editing':'Suggest changes')+'</td><td>'+esc(i.status)+'</td><td>'+esc(new Date(i.expiresAt).toLocaleDateString('en-GB'))+'</td></tr>').join('')+'</tbody></table></div></div>';
      if((d.comments||[]).length)html+='<section class="document-review-records"><h3>Comments and suggestions</h3>'+d.comments.map(x=>'<article class="document-review-record"><p><strong>'+esc(x.author||x.role||'Reviewer')+'</strong> · '+esc(x.status||'open')+'</p><blockquote>'+esc(x.quote)+'</blockquote><p>'+esc(x.body)+'</p>'+button('comment-toggle:'+x.id,(x.status==='resolved'?'Reopen':'Resolve'),state.busy)+'</article>').join('')+'</section>';
      if((d.proposals||[]).length)html+='<section class="document-review-records"><h3>Proposed revisions</h3>'+d.proposals.map(x=>'<article class="document-review-record"><p><strong>'+esc(x.reviewer)+'</strong> · '+esc(x.status||'pending')+' · '+esc(new Date(x.createdAt).toLocaleString('en-GB'))+'</p><p>'+x.paragraphs.length+' edited paragraphs</p>'+button('proposal-reject:'+x.id,'Reject proposal',state.busy)+'</article>').join('')+'</section>';
      if((d.invitations||[]).length)html+='<section class="document-review-records"><h3>Review invitations</h3>'+d.invitations.map(x=>'<article class="document-review-record"><p><strong>'+esc(x.email)+'</strong> · '+esc(x.mode==='edit'?'Direct editing':'Suggest changes')+' · '+esc(x.status)+'</p><p class="muted small">Expires '+esc(new Date(x.expiresAt).toLocaleString('en-GB'))+'</p>'+(['sent','pending'].includes(x.status)?button('revoke-invitation:'+x.id,'Revoke link',state.busy):'')+'</article>').join('')+'</section>';
      html+='<div class="document-preview"><div class="section-heading"><h3>Text preview</h3><span class="muted small">Version '+esc(d.currentVersion)+'</span></div>'+(d.paragraphs||[]).map(p=>'<p>'+esc(p.text)+'</p>').join('')+'<footer class="document-watermark-footer">'+esc(d.watermarkPreview?.text||'')+'</footer></div></section>';
    }
    return html;
  }
  async function load() {
    try{const r=await fetch('/api/documents',{cache:'no-store'}),b=await r.json();if(!r.ok)throw new Error(b.error||'Could not load documents.');state.documents=b.documents||[];state.error='';}
    catch(e){state.error=e.message;}render();
  }
  async function open(id) {
    state.selected=id;state.busy=true;render();
    try{const r=await fetch('/api/documents/'+encodeURIComponent(id),{cache:'no-store'}),b=await r.json();if(!r.ok)throw new Error(b.error||'Could not open document.');state.detail=b.document;state.watermark=b.document.watermark||{enabled:true,template:DEFAULT};state.error='';}
    catch(e){state.error=e.message;state.detail=null;}state.busy=false;render();
  }
  async function upload(form) {
    const data=new FormData(form);state.busy=true;state.error='';render();
    try{const r=await fetch('/api/documents',{method:'POST',body:data}),b=await r.json();if(!r.ok)throw new Error(b.error||'Upload failed.');state.documents.unshift(b.document);await open(b.document.id);status('Document uploaded to your private library.');}
    catch(e){state.error=e.message;state.busy=false;render();}
  }
  async function reviewAction(action,id) {
    const body=action==='revoke-invitation'?{action:'revoke-invitation',invitationId:id}:action==='comment-toggle'?{action:'comment-status',commentId:id,status:(state.detail.comments||[]).find(x=>x.id===id)?.status==='resolved'?'open':'resolved'}:{action:'proposal-status',proposalId:id,status:'rejected'};
    state.busy=true;render();
    try{const r=await fetch('/api/documents/'+encodeURIComponent(state.selected),{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}),b=await r.json();if(!r.ok)throw new Error(b.error||'Could not update review.');const refreshed=await fetch('/api/documents/'+encodeURIComponent(state.selected),{cache:'no-store'});const latest=await refreshed.json();if(!refreshed.ok)throw new Error(latest.error||'Could not refresh document.');state.detail=latest.document;state.watermark=latest.document.watermark;status('Review record updated.');}
    catch(e){state.error=e.message;}state.busy=false;render();
  }
  async function sendInvitation(form) {
    const data=new FormData(form),body={email:data.get('email'),reviewerName:data.get('reviewerName'),mode:data.get('mode'),days:Number(data.get('days')),emailTemplate:{subject:data.get('subject'),heading:data.get('heading'),message:data.get('message'),button:data.get('button'),footer:data.get('footer')}};
    state.busy=true;state.error='';render();
    try{const r=await fetch('/api/documents/'+encodeURIComponent(state.selected)+'/invitations',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}),b=await r.json();if(!r.ok)throw new Error(b.error||'Invitation could not be sent.');state.detail.invitations=[...(state.detail.invitations||[]),b.invitation];status('Reviewer invitation sent.');}
    catch(e){state.error=e.message;}state.busy=false;render();
  }
  async function saveWatermark() {
    const enabled=document.querySelector('#document-watermark-enabled')?.checked??true,template=document.querySelector('#document-watermark-template')?.value??DEFAULT;state.busy=true;render();
    try{const r=await fetch('/api/documents/'+encodeURIComponent(state.selected),{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'watermark',watermark:{enabled,template}})}),b=await r.json();if(!r.ok)throw new Error(b.error||'Could not save watermark.');state.watermark=b.watermark;state.detail.watermarkPreview=b.preview;state.detail.watermark=b.watermark;state.error='';status('Document watermark settings saved.');}
    catch(e){state.error=e.message;}state.busy=false;render();
  }
  function bind(root) {
    root.querySelector('#document-upload-form')?.addEventListener('submit',e=>{e.preventDefault();upload(e.currentTarget);});
    root.querySelector('#document-invitation-form')?.addEventListener('submit',e=>{e.preventDefault();sendInvitation(e.currentTarget);});
    root.querySelectorAll('[data-document-open]').forEach(el=>el.addEventListener('click',()=>open(el.dataset.documentOpen)));
    root.querySelector('[data-document-action="refresh"]')?.addEventListener('click',()=>open(state.selected));
    root.querySelectorAll('[data-document-action]').forEach(el=>{const [action,id]=el.dataset.documentAction.split(':');if(['comment-toggle','proposal-reject','revoke-invitation'].includes(action))el.addEventListener('click',()=>reviewAction(action,id));});
    root.querySelector('[data-document-action="save-watermark"]')?.addEventListener('click',saveWatermark);
    const updatePreview=()=>{const template=root.querySelector('#document-watermark-template')?.value||DEFAULT,role=root.querySelector('#document-watermark-role')?.value||'RESEARCHER';const v=template.replaceAll('{DATETIME}','2026-11-24 17:30:00 UTC').replaceAll('{DATE}','2026-11-24').replaceAll('{TIME}','17:30:00 UTC').replaceAll('{ROLE}',role).replaceAll('{DOCUMENT}',state.detail?.title||'Document').replaceAll('{REVIEWER}','Reviewer');const el=root.querySelector('#document-watermark-preview');if(el)el.textContent=v;};root.querySelector('#document-watermark-template')?.addEventListener('input',updatePreview);root.querySelector('#document-watermark-role')?.addEventListener('change',updatePreview);
    root.querySelector('#document-watermark-enabled')?.addEventListener('change',e=>{const input=root.querySelector('#document-watermark-template');if(input)input.disabled=!e.currentTarget.checked;const p=root.querySelector('#document-watermark-preview');if(p)p.textContent=e.currentTarget.checked?(input?.value||DEFAULT):'Watermark disabled';});
  }
  return { markup, bind, load };
}
