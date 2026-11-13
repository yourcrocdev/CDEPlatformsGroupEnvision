import { authConfigured } from '../../lib/owner.js';
import QuestionnaireReview from './questionnaire-review.jsx';
export const metadata = { title: 'Questionnaire review · Envision', robots: { index: false, follow: false }, referrer: 'no-referrer' };
export default function ReviewPage() { return <QuestionnaireReview authAvailable={authConfigured()} />; }
