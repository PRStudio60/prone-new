import sampleCorporatePr from '../assets/images/sample_corporate_pr_1795409432725.jpg';
import sampleCrepeShop from '../assets/images/sample_crepe_shop_1795409431587.jpg';
import sampleHairSalon from '../assets/images/sample_hair_salon_1795409431674.jpg';
import samplePoliticsCivic from '../assets/images/sample_politics_civic_1795409431265.jpg';
import sampleSchoolClub from '../assets/images/sample_school_club_1795409431811.jpg';
import { VideoCategoryId } from '../types/video';

export const CATEGORY_THUMBNAILS: Record<VideoCategoryId, string> = {
  politics: samplePoliticsCivic,
  local: sampleCrepeShop,
  school: sampleSchoolClub,
  personal: sampleHairSalon,
  business: sampleCorporatePr,
};
