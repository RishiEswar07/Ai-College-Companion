export const DOCUMENT_CATEGORIES = [
  'Syllabus',
  'Timetable',
  'Regulations',
  'Placement',
  'Circulars',
  'Academic Materials',
  'Other',
];

export const MAX_UPLOAD_SIZE_MB = 10;
export const MAX_UPLOAD_SIZE_BYTES = MAX_UPLOAD_SIZE_MB * 1024 * 1024;

export const MODULE_TYPES = {
  COLLEGE: 'college',
  ACADEMIC: 'academic',
  PLACEMENT: 'placement',
  REGULATION: 'regulation',
};

export const APP_MODULES = [
  {
    id: 'college',
    title: 'College Knowledge Assistant',
    shortTitle: 'College Assistant',
    description: 'Ask grounded questions across timetables, circulars, handbooks, and syllabus PDFs with exact page citations.',
    path: '/assistant',
    badge: 'RAG Search',
  },
  {
    id: 'academic',
    title: 'Academic Assistant',
    shortTitle: 'Academic Assistant',
    description: 'Extract important topics, build personalized exam study plans, and generate practice questions from syllabi.',
    path: '/academic',
    badge: 'Study Planner',
  },
  {
    id: 'placement',
    title: 'Placement Assistant',
    shortTitle: 'Placement Assistant',
    description: 'Check CGPA, arrear, and skill eligibility against uploaded company placement criteria and compare resumes.',
    path: '/placement',
    badge: 'Eligibility',
  },
  {
    id: 'regulation',
    title: 'Regulation Analyzer',
    shortTitle: 'Regulation Analyzer',
    description: 'Compare old and new regulation PDFs to highlight changed rules, attendance norms, and exam eligibility.',
    path: '/regulations',
    badge: 'Diff Analysis',
  },
];
