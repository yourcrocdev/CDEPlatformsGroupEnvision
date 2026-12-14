import DocumentReviewer from './reviewer.jsx';
import { brand as siteBrand } from '../../epq-survey-studio/src/brand.js';
export const metadata={title:`Document review · ${siteBrand.product}`,robots:{index:false,follow:false},referrer:'no-referrer'};
export default function DocumentReviewPage(){return <DocumentReviewer/>;}
