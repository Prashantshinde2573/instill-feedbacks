import type { QuestionId } from '../survey/questions';

export interface PublicConfig {
  title: string;
  description: string;
  status: 'active' | 'inactive';
}

export interface Settings {
  title: string;
  description: string;
  status: 'active' | 'inactive';
  publicLink: string;
  notifyEnabled: boolean;
  notifyEmails: string;
  thanksEnabled: boolean;
  thanksSubject: string;
  thanksMessage: string;
}

export interface Respondent { name: string; email: string; country: string }

export interface ResponseRow {
  id: string;
  date: string;
  time: string;
  submittedAt: string;
  durationSec: number | null;
  status: 'Completed';
  name: string;
  email: string;
  country: string;
  answers: Record<QuestionId, string | string[]>;
  device?: string;
}

export interface ResponsesPage {
  total: number;
  totalAll: number;
  page: number;
  pageSize: number;
  pages: number;
  countries: string[];
  rows: ResponseRow[];
}

export interface OptionStat { label: string; count: number; pct: number; shareOfSelections: number }
export interface ChoiceSummary {
  id: QuestionId; type: 'single' | 'multi'; text: string;
  answered: number; total: number; selections: number;
  options: OptionStat[];
  trend: { date: string; counts: Record<string, number> }[];
}
export interface TextSummary {
  id: QuestionId; type: 'text'; text: string; answered: number; total: number;
  responses: { id: string; date: string; time: string; text: string }[];
}
export type QuestionSummary = ChoiceSummary | TextSummary;
export interface Summary { totalResponses: number; questions: QuestionSummary[] }

export interface DayPoint { date: string; views: number; starts: number; submissions: number }
export interface Performance {
  views: number; starts: number; submissions: number;
  completionRate: number | null; dropOffRate: number | null; startRate: number | null;
  avgDurationSec: number | null; medianDurationSec: number | null; durationSamples: number;
  abandonSignals: number;
  series: DayPoint[];
  devices: { device: string; views: number; starts: number; submissions: number }[];
}

export interface Overview {
  totals: { views: number; starts: number; submissions: number; completionRate: number | null; avgDurationSec: number | null; responses: number };
  series: DayPoint[];
  hourly: { hour: number; submissions: number }[];
  satisfaction: { id: string; text: string; answered: number; favorable: number; pct: number | null; positives: string[] }[];
  countries: { country: string; count: number; pct: number }[];
  insights: { question: string; text: string }[];
  recent: ResponseRow[];
  generatedAt: string;
}

export interface DateRange { from: string; to: string; preset: string }
export type Filters = Partial<Record<QuestionId | 'country', string[]>>;
