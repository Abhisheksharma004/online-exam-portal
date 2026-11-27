export interface TestSection {
  id: string;
  name: string;
  questions: number;
  durationMinutes: number;
}

export interface MockTest {
  dbId?: number;
  id: string;
  title: string;
  category: string;
  examName: string;
  questions: number;
  durationMinutes: number;
  totalMarks: number;
  negativeMarking?: string;
  sections?: TestSection[];
  languages: string[];
  isFree: boolean;
  participants: number;
  rating: number;
  tag: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface ExamCategory {
  id: string;
  name: string;
  icon: string;
  count: string;
  targetExams?: string;
}
