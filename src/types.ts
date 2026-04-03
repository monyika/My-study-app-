/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export interface QuizQuestion {
  question: string;
  options: string[];
  correctAnswer: number;
  explanation: string;
}

export interface Flashcard {
  front: string;
  back: string;
}

export interface Lesson {
  day: number;
  topic: string;
  subtopics: string[];
  content: string;
  quiz: QuizQuestion[];
  flashcards: Flashcard[];
  completed: boolean;
  score?: number; // Quiz score
  completedAt?: number;
}

export interface StudyPlan {
  id: string;
  userId: string;
  title: string;
  category: string;
  totalDays: number;
  currentDay: number;
  lessons: Lesson[];
  createdAt: number;
  lastAccessedAt?: number;
  status: 'active' | 'completed';
}

export interface UserProfile {
  id?: string;
  uid: string;
  email: string;
  displayName: string;
  photoURL?: string;
  streak: number;
  lastCompletionDate?: number;
  bestStreak: number;
  totalPoints: number;
}

export interface DailyTask {
  id: string;
  userId: string;
  title: string;
  completed: boolean;
  date: string; // YYYY-MM-DD
  type: 'study' | 'custom';
  planId?: string;
  lessonDay?: number;
}
