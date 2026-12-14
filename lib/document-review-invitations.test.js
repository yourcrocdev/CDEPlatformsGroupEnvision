import test from 'node:test';
import assert from 'node:assert/strict';
import { invitationTemplate } from './document-review-invitations.js';
test('expands custom invitation placeholders and escapes reviewer content',()=>{
 const result=invitationTemplate({subject:'Review {DOCUMENT}',heading:'Hello {REVIEWER}',message:'Please see {DOCUMENT}',button:'Review now',footer:'Role: {ROLE}'},{documentTitle:'Protocol <draft>',reviewer:'A <B>',mode:'edit',expires:'tomorrow',url:'https://example.test/document-review?token=abc'});
 assert.equal(result.subject,'Review Protocol <draft>');
 assert.match(result.html,/Protocol &lt;draft&gt;/);
 assert.match(result.html,/Hello A &lt;B&gt;/);
 assert.match(result.html,/Role: Editor/);
 assert.match(result.text,/Protocol <draft>/);
});
test('uses neutral branded defaults for an invitation email',()=>{
 const result=invitationTemplate({}, {documentTitle:'Study',mode:'suggest',url:'https://example.test'});
 assert.match(result.html,/Envision/);
 assert.doesNotMatch(result.html,/CDE/);
 assert.match(result.subject,/Study/);
 assert.match(result.html,/Reviewer/);
});
