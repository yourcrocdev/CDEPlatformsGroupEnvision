import PrivateQuestionnaire from './private-questionnaire.jsx';
import { brand as siteBrand } from '../../epq-survey-studio/src/brand.js';
export const metadata={title:`Private questionnaire · ${siteBrand.owner}`,robots:{index:false,follow:false},referrer:'no-referrer'};
export default function Participate(){return <PrivateQuestionnaire />;}
