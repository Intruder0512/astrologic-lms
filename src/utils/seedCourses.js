// Seeds the course catalogue for ICAS (Purushottamanand Ashram).
// IMPORTANT: per the official ICAS chapter registry (icasindia.org/ICAS/Centres.html),
// this chapter is registered to teach ONLY Jyotish Praveena and Jyotish Visharada,
// both Online and Direct Classroom. Do not add Vastu, Nakshatra, Hasta Rekha, Nadi,
// or Jyotish Bhushan courses here without first confirming the chapter has been
// registered to teach them - those belong to other chapters (e.g. Lucknow-II).
require('dotenv').config();
const { connectDB, waitForConnection } = require('../config/db');
const Course = require('../models/Course');

const courses = [
  {
    title: 'Jyotish Praveena',
    courseCode: 'LKO3-JP-101',
    category: 'astrology',
    level: 'beginner',
    shortDescription: 'Foundational one-year certificate course in Vedic astrology - Year 1 of the two-year Praveena-to-Visharada pathway.',
    description:
      'Jyotish Praveena is the entry point into classical Vedic astrology under the official Indian Council of Astrological Sciences syllabus - a full one-year program (Year 1 of a two-year pathway) covering astronomy, horoscope casting, and the fundamentals of the zodiac, planets, rashis and houses, building toward delineation, transit and muhurta. On completion, students continue directly into Jyotish Visharada (Year 2) for advanced techniques. Two semesters, two papers each, with examinations held nationally each June and December. Available online and in direct classroom sessions at our Purushottamanand Ashram centre.',
    learningOutcomes: [
      'Cast and read a birth chart (kundli) using both classical and modern methods',
      'Understand the twelve rashis, nine grahas, twelve bhavas and core astronomical principles behind them',
      'Judge the strength of a horoscope through basic delineation techniques',
      'Apply the fundamentals of dasha, transit and muhurta',
    ],
    eligibility:
      'Minimum age 18 years. Candidate must be a Life Member of the Indian Council of Astrological Sciences (we assist with this during registration). Candidate must have passed the SSLC examination (10th standard) or equivalent.',
    requiredDocuments: ['Photo', 'ID proof', 'Address proof', '10th standard (SSLC) certificate or equivalent'],
    syllabus: [
      {
        moduleTitle: 'Semester 1, Paper I - Part 1: General Astrology',
        topics: ['Introduction to astrology', 'Relevance of astrology', 'History of astrology', 'Astrology and karma theory', 'Astrology, modern science and psychology'],
      },
      {
        moduleTitle: 'Semester 1, Paper I - Part 2: Astronomy Relevant to Astrology',
        topics: ['The solar system, the Earth and the Moon', 'The zodiac and eclipses', 'Ayanamsha and planetary motion', 'Astronomical coordinate systems'],
      },
      {
        moduleTitle: 'Semester 1, Paper II - Part 1: Mathematical Astrology',
        topics: ['Time measure, differences and conversion', 'Sidereal time, sunrise and sunset', 'Panchanga and horoscope casting', 'Ascendant, planetary positions and dasha system', 'Bhavas and varga (divisional) charts'],
      },
      {
        moduleTitle: 'Semester 1, Paper II - Part 2: Predictive Astrology',
        topics: ['The rashis, the lagna and the bhavas', 'The navagrahas (nine planets)', 'The nakshatras (constellations)', 'The yogas (astrological combinations)'],
      },
      {
        moduleTitle: 'Semester 2, Paper III: Delineation, Dasha and Transit',
        topics: ['Delineation of the horoscope', 'Yogas and divisional charts', 'The dasha system and Vimshottari Dasha', 'Basic and special transit'],
      },
      {
        moduleTitle: 'Semester 2, Paper IV: Varshaphala (Tajika) and Muhurta',
        topics: ['Annual chart, Muntha and Varshesha', 'Tajika yogas, sahams and Tri-Pataki Chakra', 'Muhurta basics: vaara, tithi, nakshatra, yoga, karana', 'Doshas and shodasha samskaras'],
      },
    ],
    faqs: [
      { question: 'How long does this course actually take?', answer: 'A full year - two semesters of two papers each, with national ICAS examinations in June and December.' },
      { question: 'Do I need to be an ICAS member to join?', answer: 'Yes - candidates must be a Life Member of the Indian Council of Astrological Sciences and have passed SSLC (10th standard) or equivalent. We guide you through the membership step during registration.' },
      { question: 'Is the certificate recognised nationally?', answer: 'Yes - it is issued by the Indian Council of Astrological Sciences (Regd.), Chennai, the same body that certifies all ICAS chapters across India.' },
      { question: 'Can I attend online if I don\'t live in Lucknow?', answer: 'Yes, this course runs both online and in our physical classroom at Purushottamanand Ashram - you can choose either when you register.' },
    ],
    mode: 'hybrid',
    durationWeeks: 52,
    totalSessions: 48,
    sessionDurationMinutes: 90,
    fee: 8000,
    certificateOffered: true,
    certificateRules: 'Certified by the Indian Council of Astrological Sciences (Regd.), Chennai, on successful completion of coursework and the national examination (held each June and December).',
    language: 'both',
    status: 'published',
  },
  {
    title: 'Jyotish Visharada',
    courseCode: 'LKO3-JV-201',
    category: 'astrology',
    level: 'intermediate',
    shortDescription: 'Advanced one-year certificate course - Year 2, continuing directly from Jyotish Praveena into a complete two-year pathway.',
    description:
      'Jyotish Visharada is Year 2 of the two-year ICAS pathway, continuing directly from Jyotish Praveena (Year 1) into Ashtakavarga, Shadbala, Horary (Prashna Shastra), Longevity, Medical Astrology, Jaimini Paddhati, Marriage Matching, and Mundane Astrology. Together, Praveena and Visharada form a complete two-year certification journey under the official ICAS national syllabus. Two semesters of three papers each, with examinations held nationally each June and December. Available online and in direct classroom sessions at our Purushottamanand Ashram centre.',
    learningOutcomes: [
      'Apply Ashtakavarga and Shadbala to judge planetary and chart strength',
      'Analyse Horary (Prashna), Longevity and Medical Astrology charts',
      'Work with Jaimini Paddhati - karakas, argalas, arudha padas and Jaimini dashas',
      'Match horoscopes for marriage and apply advanced predictive and mundane techniques',
    ],
    eligibility:
      'Completion of Jyotish Praveena. Minimum age 18 years. Candidate must be a Life Member of the Indian Council of Astrological Sciences and have passed the SSLC examination (10th standard) or equivalent.',
    requiredDocuments: ['Photo', 'ID proof', 'Jyotish Praveena certificate'],
    syllabus: [
      {
        moduleTitle: 'Semester 1, Paper I: Ashtakavarga and Horary Astrology',
        topics: ['Bhinnashtakavarga, Sarvashtakavarga and Prastara charts', 'Ashtakavarga in transit and Vimshottari Dasha', 'Introduction to Prashna Shastra', 'Analysing a Prashna chart for specific life events'],
      },
      {
        moduleTitle: 'Semester 1, Paper II: Shadbala and Judgement of Bhavas',
        topics: ['The six components of Shadbala (Sthana, Dig, Kaala, Cheshta, Naisargika, Drik Bala)', 'Bhava Bala', 'Effects of planets and bhava lords across rashis and bhavas', 'Advanced concepts in judging the bhavas'],
      },
      {
        moduleTitle: 'Semester 1, Paper III: Longevity and Medical Astrology',
        topics: ['Longevity: Pindayurdaya, Amshayurdaya and Jaimini methods', 'Astrology and disease - body parts and disease parameters', 'Eye, ENT, mouth, mental, lung and heart diseases', 'Cancer and miscellaneous diseases'],
      },
      {
        moduleTitle: 'Semester 2, Paper IV: Dasha Systems and Timing by Transit',
        topics: ['Vimshottari Dasha - general and modified results', 'Special dashas and Yogini Dasha', 'Transit results from the natal Moon', 'Nakshatra transit and special tools for timing events'],
      },
      {
        moduleTitle: 'Semester 2, Paper V: Jaimini Paddhati and Marriage Matching',
        topics: ['Jaimini karakas, aspects, argalas and arudha padas', 'Jaimini dasha systems and yogas', 'Factors for marriage agreement and Kuja Dosha', 'Timing of marriage'],
      },
      {
        moduleTitle: 'Semester 2, Paper VI: Advanced Prediction and Mundane Astrology',
        topics: ['Education, marriage, progeny, property, wealth and profession', 'Foreign travel/settlement and co-borns', 'Natural, political and financial mundane astrology'],
      },
    ],
    faqs: [
      { question: 'What\'s the difference between Praveena and Visharada?', answer: 'Praveena teaches you to cast and read a chart. Visharada is the advanced one-year program - Ashtakavarga, Shadbala, Horary, Medical and Mundane Astrology, Jaimini Paddhati and marriage matching.' },
      { question: 'Do I need to have completed Praveena specifically at ICAS?', answer: 'Completion of Jyotish Praveena is required for enrolment - contact us if you completed it through a different recognised body and we\'ll confirm eligibility.' },
      { question: 'How long does this course take, and when are exams?', answer: 'A full year - two semesters of three papers each, with national ICAS examinations each June and December.' },
    ],
    mode: 'hybrid',
    durationWeeks: 52,
    totalSessions: 48,
    sessionDurationMinutes: 90,
    fee: 12000,
    certificateOffered: true,
    certificateRules: 'Certified by the Indian Council of Astrological Sciences (Regd.), Chennai, on successful completion of coursework and the national examination (held each June and December).',
    language: 'both',
    status: 'published',
  },
];

const upsertCourses = async () => {
  let created = 0;
  let updated = 0;

  for (const courseData of courses) {
    const existing = await Course.findOne({ courseCode: courseData.courseCode });
    if (existing) {
      await Course.updateOne({ courseCode: courseData.courseCode }, courseData);
      updated++;
      continue;
    }
    await Course.create(courseData);
    created++;
  }

  return { created, updated };
};

module.exports = { courses, upsertCourses };

// Only run the CLI bootstrapping (connect, seed, exit) when this file is
// executed directly (npm run seed:courses) - not when it's require()'d as
// a module, e.g. by the admin reseed-courses endpoint, which needs
// upsertCourses() without the process.exit() that would kill the server.
if (require.main === module) {
  (async () => {
    connectDB();
    await waitForConnection();
    const { created, updated } = await upsertCourses();
    console.log(`Course seed complete: ${created} created, ${updated} updated to match latest content.`);
    process.exit(0);
  })().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
