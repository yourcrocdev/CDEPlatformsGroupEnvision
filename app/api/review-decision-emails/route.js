import {Resend} from 'resend';
import {ownerId,json,readJSON} from '../../../lib/api.js';
import {readPrivate,writePrivate} from '../../../lib/cloud-storage.js';
import {manageReview} from '../../../lib/questionnaire-reviews.js';
import {decisionEventKey,notifyReviewDecision} from '../../../lib/review-decision-notifications.js';
export const dynamic='force-dynamic';
export async function POST(request) {
  try {
    const owner=await ownerId(request,true),body=await readJSON(request);
    const {link}=await manageReview(readPrivate,writePrivate,owner,{action:'load',studyId:body.studyId});
    const review=link?.reviews.find(review=>review.id===body.reviewId);
    if(!review||link.token!==body.token)return json({code:'decisionInvalid'},404);
    const result=await notifyReviewDecision(readPrivate,writePrivate,new Resend(process.env.RESEND_API_KEY),{
      owner,study:link.study,review,eventKey:decisionEventKey(link.token,review.id),origin:new URL(request.url).origin
    });
    return json(result);
  }catch(error){return json({code:error.code??'decisionEmailFailed'},error.status??503);}
}
