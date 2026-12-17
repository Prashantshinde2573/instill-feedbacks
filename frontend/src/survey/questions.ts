/**
 * The 14 approved survey questions. Wording, options and order must not change.
 * The backend (apps-script/Code.gs → QUESTIONS) holds an identical copy and is the
 * source of truth for validation; `npm run check:questions` verifies they match.
 */
export type QuestionType = 'single' | 'multi' | 'text';
export interface Question {
  id: QuestionId;
  number: number;
  type: QuestionType;
  required: boolean;
  text: string;
  options?: string[];
}
export type QuestionId = 'q1' | 'q2' | 'q3' | 'q4' | 'q5' | 'q6' | 'q7' | 'q8' | 'q9' | 'q10' | 'q11' | 'q12' | 'q13' | 'q14';
export type Answers = Partial<Record<QuestionId, string | string[]>>;

const EXTENT = ['Not at all', 'Slightly', 'Moderately', 'Significantly', 'Very significantly', 'Not enough experience to assess'];

export const QUESTIONS: Question[] = [
  { id: 'q1', number: 1, type: 'single', required: true, text: 'How frequently did you review Instill insights during the pilot?',
    options: ['After most meetings', 'Several times a week', 'About once a week', 'Occasionally', 'Rarely or never'] },
  { id: 'q2', number: 2, type: 'single', required: true, text: 'To what extent did Instill provide insights about how you or your team work together that you would not otherwise have had?',
    options: EXTENT },
  { id: 'q3', number: 3, type: 'multi', required: true, text: 'In which areas, if any, did Instill provide meaningful value? (Select all that apply.)',
    options: ['Awareness of my own contributions', 'Understanding team dynamics', 'Meeting effectiveness', 'Awareness of team strengths',
      'Identifying opportunities for improvement', 'Reinforcing positive team behaviors',
      'Understanding how our culture shows up in everyday interactions', 'Other', 'None yet'] },
  { id: 'q4', number: 4, type: 'single', required: true, text: 'Did you change any of your own behaviors or actions as a result of insights provided by Instill?',
    options: ['Yes, multiple times', 'Yes, at least once', 'Not yet, but I intend to', 'No', 'Not enough experience to assess'] },
  { id: 'q5', number: 5, type: 'single', required: true, text: 'To what extent did Instill help your team identify opportunities to work more effectively together?',
    options: EXTENT },
  { id: 'q6', number: 6, type: 'single', required: true, text: 'How valuable is the ability to receive ongoing intelligence about team behaviors and culture directly from everyday work interactions?',
    options: ['Not valuable', 'Slightly valuable', 'Moderately valuable', 'Very valuable', 'Extremely valuable', 'Unsure'] },
  { id: 'q7', number: 7, type: 'single', required: true, text: 'How comfortable were you with Instill\u2019s presence in your meetings?',
    options: ['Very uncomfortable', 'Somewhat uncomfortable', 'Neutral', 'Somewhat comfortable', 'Very comfortable', 'Not enough experience to assess'] },
  { id: 'q8', number: 8, type: 'single', required: true, text: 'How comfortable were you with Instill\u2019s approach to personal privacy?',
    options: ['Very uncomfortable', 'Somewhat uncomfortable', 'Neutral', 'Somewhat comfortable', 'Very comfortable', 'Not enough information to assess'] },
  { id: 'q9', number: 9, type: 'single', required: true, text: 'If Instill were made available to you beyond the pilot, would you choose to continue using it?',
    options: ['Definitely yes', 'Probably yes', 'Unsure', 'Probably not', 'Definitely not'] },
  { id: 'q10', number: 10, type: 'single', required: true, text: 'How likely would you be to recommend Instill to other teams within Alight?',
    options: ['Extremely likely', 'Very likely', 'Somewhat likely', 'Not very likely', 'Not at all likely', 'Not enough experience to assess'] },
  { id: 'q11', number: 11, type: 'single', required: true, text: 'How would you feel if you could no longer use Instill?',
    options: ['Very disappointed', 'Somewhat disappointed', 'Not disappointed', 'Not enough experience to assess'] },
  { id: 'q12', number: 12, type: 'text', required: false, text: 'Can you share a specific example of an insight, action or improvement that resulted from your experience with Instill? (Optional)' },
  { id: 'q13', number: 13, type: 'text', required: false, text: 'What could Instill do differently to improve your experience with its existing capabilities? (Optional)' },
  { id: 'q14', number: 14, type: 'text', required: false, text: 'What else could Instill deliver or do differently to make it even more valuable, helpful or intuitive for you and your team? (Optional)' }
];

export const QUESTION_BY_ID = Object.fromEntries(QUESTIONS.map((q) => [q.id, q])) as Record<QuestionId, Question>;
export const CHOICE_QUESTIONS = QUESTIONS.filter((q) => q.type !== 'text');
export const TEXT_QUESTIONS = QUESTIONS.filter((q) => q.type === 'text');
export const PRIVACY_NOTE = 'Please avoid including names or confidential meeting details in your written responses.';
export const EXCLUSIVE_OPTION = 'None yet';
export const MAX_TEXT = 5000;

/** Steps: one question per step for Q1–Q11, then the three written questions together. */
export const STEPS: QuestionId[][] = [
  ['q1'], ['q2'], ['q3'], ['q4'], ['q5'], ['q6'], ['q7'], ['q8'], ['q9'], ['q10'], ['q11'], ['q12', 'q13', 'q14']
];
