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
  savedQuestionsCount?: number;
  durationMinutes: number;
  totalMarks: number;
  negativeMarking?: string;
  sections?: TestSection[];
  languages: string[];
  isFree: boolean;
  participants: number;
  enrolledCount?: number;
  rating: number;
  tag: string;
  createdBy?: number | null;
  createdByName?: string | null;
  createdByRole?: string | null;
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

export interface EnrolledTestSummary {
  enrollmentId: number;
  mockTestId: number;
  mockTestTitle: string;
  categoryCode: string;
  examName: string;
  totalQuestions: number;
  totalMarks: number;
  status: string;
  enrolledAt: string;
  latestScore?: number | null;
  latestAccuracy?: number | null;
}

export interface StudentEnrollmentGroup {
  studentId: number;
  studentName: string;
  studentEmail: string;
  studentPhone: string;
  targetExam: string;
  passTier: string;
  location: string;
  totalEnrolled: number;
  lastEnrolledAt: string;
  tests: EnrolledTestSummary[];
}

export interface RegisteredStudentSummary {
  studentId: number;
  studentName: string;
  studentEmail: string;
  studentPhone: string;
  targetExam: string;
  passTier: string;
  location: string;
  isProfileCompleted: boolean;
  enrolledCount: number;
  attemptCount: number;
  createdAt: string;
}

export interface AdminAttemptRecord {
  attemptId: number;
  studentId: number;
  studentName: string;
  studentEmail: string;
  mockTestId: number;
  mockTestTitle: string;
  categoryCode: string;
  score: number;
  totalMarks: number;
  accuracy: number;
  correctCount: number;
  incorrectCount: number;
  unattemptedCount: number;
  timeSpentMinutes: number;
  rank: number;
  totalTestCandidates: number;
  submittedAt: string;
}
