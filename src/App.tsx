/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useState, useRef, useMemo } from 'react';
import { auth, db, signInWithGoogle, logout } from './firebase';
import { onAuthStateChanged, User } from 'firebase/auth';
import { collection, query, where, onSnapshot, addDoc, updateDoc, doc, deleteDoc, setDoc } from 'firebase/firestore';
import { StudyPlan, Lesson, QuizQuestion, Flashcard, UserProfile, DailyTask } from './types';
import { generateStudyPlan, generateLessonContent, generateLessonQuiz, generateLessonFlashcards } from './services/gemini';
import { generateElevenLabsSpeech } from './services/elevenlabs';
import { playFreeSpeech } from './services/freeSpeech';
import { 
  BookOpen, 
  CheckCircle2, 
  ChevronRight, 
  FileText, 
  GraduationCap, 
  LayoutDashboard, 
  LogOut, 
  Plus, 
  Trophy, 
  Zap,
  Brain, 
  Loader2,
  AlertCircle,
  X,
  ArrowLeft,
  ArrowRight,
  RefreshCw,
  Volume2,
  Menu,
  Home,
  Check,
  ChevronDown,
  ChevronUp,
  Trash2,
  Calendar,
  Users,
  User as UserIcon,
  Info,
  Play,
  Pause,
  SkipForward,
  SkipBack,
  ChevronLeft
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import ReactMarkdown from 'react-markdown';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import 'katex/dist/katex.min.css';
import * as pdfjsLib from 'pdfjs-dist';
import { createWorker } from 'tesseract.js';
import mammoth from 'mammoth';
// @ts-ignore
import pdfWorker from 'pdfjs-dist/build/pdf.worker.mjs?url';

// Utility for tailwind classes
function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

// PDF Worker setup
pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorker;

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [plans, setPlans] = useState<StudyPlan[]>([]);
  const [activePlan, setActivePlan] = useState<StudyPlan | null>(null);
  const [view, setView] = useState<'dashboard' | 'create' | 'lesson' | 'history'>('dashboard');
  const [currentLessonIndex, setCurrentLessonIndex] = useState(0);
  const [isGenerating, setIsGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [previewPlan, setPreviewPlan] = useState<{ title: string; category: string; plan: { day: number, topic: string, subtopics: string[] }[], content: string, days: number } | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [dailyTasks, setDailyTasks] = useState<DailyTask[]>([]);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  // Fetch/Sync User Profile
  useEffect(() => {
    if (!user) {
      setProfile(null);
      return;
    }

    const unsubscribe = onSnapshot(doc(db, 'users', user.uid), (snapshot) => {
      if (!snapshot.exists()) {
        // Create initial profile
        const newProfile: Omit<UserProfile, 'id'> = {
          uid: user.uid,
          email: user.email || '',
          displayName: user.displayName || 'Student',
          photoURL: user.photoURL || undefined,
          streak: 0,
          bestStreak: 0,
          totalPoints: 0
        };
        setDoc(doc(db, 'users', user.uid), newProfile);
      } else {
        const p = { id: snapshot.id, ...snapshot.data() } as UserProfile;
        
        // Check for streak reset
        if (p.lastCompletionDate) {
          const lastDate = new Date(p.lastCompletionDate).toISOString().split('T')[0];
          const today = new Date().toISOString().split('T')[0];
          const yesterday = new Date();
          yesterday.setDate(yesterday.getDate() - 1);
          const yesterdayStr = yesterday.toISOString().split('T')[0];
 
          if (lastDate !== today && lastDate !== yesterdayStr && p.streak > 0) {
            updateDoc(doc(db, 'users', user.uid), { streak: 0 });
          }
        }
        setProfile(p);
      }
    }, (error) => {
      console.error("Profile fetch error:", error);
    });

    return () => unsubscribe();
  }, [user]);

  // Fetch Daily Tasks
  useEffect(() => {
    if (!user) {
      setDailyTasks([]);
      return;
    }

    const today = new Date().toISOString().split('T')[0];
    const q = query(collection(db, 'dailyTasks'), where('userId', '==', user.uid), where('date', '==', today));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const tasks = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as DailyTask));
      setDailyTasks(tasks);
    }, (error) => {
      console.error("Daily tasks fetch error:", error);
    });

    return () => unsubscribe();
  }, [user]);

  // Sync lessons to daily tasks
  useEffect(() => {
    if (!user || plans.length === 0) return;

    const today = new Date().toISOString().split('T')[0];
    plans.forEach(plan => {
      if (plan.status === 'active') {
        const currentLesson = plan.lessons[plan.currentDay - 1];
        if (currentLesson) {
          const taskExists = dailyTasks.some(t => t.planId === plan.id && t.lessonDay === plan.currentDay);
          if (!taskExists) {
            const newTask: Omit<DailyTask, 'id'> = {
              userId: user.uid,
              title: `Lesson: ${currentLesson.topic}`,
              completed: currentLesson.completed,
              date: today,
              type: 'study',
              planId: plan.id,
              lessonDay: plan.currentDay
            };
            addDoc(collection(db, 'dailyTasks'), newTask);
          }
        }
      }
    });
  }, [user, plans, dailyTasks]);

  const handleAddTask = async (title: string) => {
    if (!user) return;
    const today = new Date().toISOString().split('T')[0];
    const newTask: Omit<DailyTask, 'id'> = {
      userId: user.uid,
      title,
      completed: false,
      date: today,
      type: 'custom'
    };
    await addDoc(collection(db, 'dailyTasks'), newTask);
  };

  const handleToggleTask = async (taskId: string, completed: boolean) => {
    await updateDoc(doc(db, 'dailyTasks', taskId), { completed });
    
    // If completing a task, check if we should update streak
    if (completed && profile && profile.id) {
      const today = new Date().toISOString().split('T')[0];
      const lastDate = profile.lastCompletionDate ? new Date(profile.lastCompletionDate).toISOString().split('T')[0] : null;
      
      if (lastDate !== today) {
        let newStreak = 1;
        const yesterday = new Date();
        yesterday.setDate(yesterday.getDate() - 1);
        const yesterdayStr = yesterday.toISOString().split('T')[0];
        
        if (lastDate === yesterdayStr) {
          newStreak = profile.streak + 1;
        }
        
        const updates: any = {
          streak: newStreak,
          lastCompletionDate: Date.now(),
          totalPoints: (profile.totalPoints || 0) + 10
        };
        
        if (newStreak > (profile.bestStreak || 0)) {
          updates.bestStreak = newStreak;
        }
        
        await updateDoc(doc(db, 'users', profile.id), updates);
      }
    }
  };

  const audioSourceRef = useRef<AudioBufferSourceNode | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);

  const handleSpeak = async (text: string, preGeneratedBase64?: string) => {
    if (isSpeaking) {
      if (audioSourceRef.current) {
        audioSourceRef.current.stop();
        audioSourceRef.current = null;
      }
      // Stop Web Speech if active
      window.speechSynthesis.cancel();
      setIsSpeaking(false);
      if (!text && !preGeneratedBase64) return; // Just stopping
    }

    if (!text && !preGeneratedBase64) return;

    setIsSpeaking(true);
    try {
      // Use free speech service
      await playFreeSpeech(text);
      setIsSpeaking(false);
    } catch (err) {
      console.error(err);
      setError('Failed to generate speech.');
      setIsSpeaking(false);
    }
  };

  // Auth listener
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (u) => {
      setUser(u);
      setLoading(false);
    });
    return () => unsubscribe();
  }, []);

  // Plans listener
  useEffect(() => {
    if (!user) {
      setPlans([]);
      return;
    }
    const q = query(collection(db, 'studyPlans'), where('userId', '==', user.uid));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const p = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as StudyPlan));
      setPlans(p);
    });
    return () => unsubscribe();
  }, [user]);

  const handleCreatePlan = async (textbookContent: string, days: number) => {
    if (!user) return;
    setIsGenerating(true);
    setError(null);
    try {
      const result = await generateStudyPlan(textbookContent, days);
      setPreviewPlan({ ...result, content: textbookContent, days });
    } catch (err) {
      console.error(err);
      setError('Failed to generate study plan. Please try again.');
    } finally {
      setIsGenerating(false);
    }
  };

  const confirmPlan = async () => {
    if (!user || !previewPlan) return;
    setIsGenerating(true);
    try {
      // Initialize lessons with topics and subtopics
      const lessons: Lesson[] = previewPlan.plan.map((item) => ({
        day: item.day,
        topic: item.topic,
        subtopics: item.subtopics,
        content: '',
        quiz: [],
        flashcards: [],
        completed: false
      }));

      const newPlan: Omit<StudyPlan, 'id'> = {
        userId: user.uid,
        title: previewPlan.title,
        category: previewPlan.category,
        totalDays: previewPlan.days,
        currentDay: 1,
        lessons,
        createdAt: Date.now(),
        status: 'active',
        // @ts-ignore - adding content to plan
        content: previewPlan.content.substring(0, 500000) 
      };

      const docRef = await addDoc(collection(db, 'studyPlans'), newPlan);
      setActivePlan({ id: docRef.id, ...newPlan } as StudyPlan);
      setPreviewPlan(null);
      setView('dashboard');
    } catch (err) {
      console.error(err);
      setError('Failed to save study plan.');
    } finally {
      setIsGenerating(false);
    }
  };

  const handleStartLesson = async (plan: StudyPlan, index: number) => {
    setActivePlan(plan);
    setCurrentLessonIndex(index);
    setView('lesson');
    
    // Update last accessed time
    await updateDoc(doc(db, 'studyPlans', plan.id), {
      lastAccessedAt: Date.now()
    });
  };

  const handleGenerateContent = async () => {
    if (!activePlan) return;
    const lesson = activePlan.lessons[currentLessonIndex];
    setIsGenerating(true);
    try {
      // @ts-ignore
      const content = await generateLessonContent(activePlan.content || "", lesson.topic, lesson.subtopics || [], lesson.day, currentLessonIndex > 0 ? activePlan.lessons[currentLessonIndex-1].score : undefined);
      
      const updatedLessons = [...activePlan.lessons];
      updatedLessons[currentLessonIndex] = { ...lesson, content };
      
      await updateDoc(doc(db, 'studyPlans', activePlan.id), {
        lessons: updatedLessons
      });
      
      setActivePlan({ ...activePlan, lessons: updatedLessons });
    } catch (err) {
      console.error(err);
      setError('Failed to generate lesson content.');
    } finally {
      setIsGenerating(false);
    }
  };

  const handleGenerateQuiz = async () => {
    if (!activePlan) return;
    const lesson = activePlan.lessons[currentLessonIndex];
    setIsGenerating(true);
    try {
      // @ts-ignore
      const quiz = await generateLessonQuiz(activePlan.content || "", lesson.topic, lesson.subtopics || [], lesson.day);
      
      const updatedLessons = [...activePlan.lessons];
      updatedLessons[currentLessonIndex] = { ...lesson, quiz };
      
      await updateDoc(doc(db, 'studyPlans', activePlan.id), {
        lessons: updatedLessons
      });
      
      setActivePlan({ ...activePlan, lessons: updatedLessons });
    } catch (err) {
      console.error(err);
      setError('Failed to generate quiz.');
    } finally {
      setIsGenerating(false);
    }
  };

  const handleGenerateFlashcards = async () => {
    if (!activePlan) return;
    const lesson = activePlan.lessons[currentLessonIndex];
    setIsGenerating(true);
    try {
      // @ts-ignore
      const flashcards = await generateLessonFlashcards(activePlan.content || "", lesson.topic, lesson.subtopics || [], lesson.day);
      
      const updatedLessons = [...activePlan.lessons];
      updatedLessons[currentLessonIndex] = { ...lesson, flashcards };
      
      await updateDoc(doc(db, 'studyPlans', activePlan.id), {
        lessons: updatedLessons
      });
      
      setActivePlan({ ...activePlan, lessons: updatedLessons });
    } catch (err) {
      console.error(err);
      setError('Failed to generate flashcards.');
    } finally {
      setIsGenerating(false);
    }
  };

  const handleCompleteLesson = async (score: number) => {
    if (!activePlan) return;
    const updatedLessons = [...activePlan.lessons];
    updatedLessons[currentLessonIndex] = { 
      ...updatedLessons[currentLessonIndex], 
      completed: true,
      score,
      completedAt: Date.now()
    };

    const nextDay = Math.min(activePlan.totalDays, activePlan.currentDay + 1);
    const isFinished = updatedLessons.every(l => l.completed);

    await updateDoc(doc(db, 'studyPlans', activePlan.id), {
      lessons: updatedLessons,
      currentDay: nextDay,
      status: isFinished ? 'completed' : 'active'
    });

    setView('dashboard');
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-neutral-50 flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-neutral-400" />
      </div>
    );
  }

  if (!user) {
    return (
      <LoginView 
        onLogin={async () => {
          try {
            await signInWithGoogle();
          } catch (err: any) {
            setError(err.message || 'Failed to sign in');
          }
        }} 
      />
    );
  }

  return (
    <div className="min-h-screen bg-[#F3F0FF] text-slate-900 font-sans selection:bg-indigo-100 flex flex-col md:flex-row">
      <audio ref={audioRef} hidden />
      
      {/* Desktop Sidebar */}
      <aside className="hidden md:flex w-60 bg-white border-r border-indigo-50 flex-col sticky top-0 h-screen shadow-sm">
        <div className="p-4 flex items-center gap-2 border-b border-indigo-50">
          <div className="w-8 h-8 rounded-xl bg-gradient-brand flex items-center justify-center shadow-md">
            <GraduationCap className="w-5 h-5 text-white" />
          </div>
          <span className="font-black text-lg tracking-tighter bg-gradient-brand bg-clip-text text-transparent">StudyFlow</span>
        </div>
        
        <nav className="flex-1 p-3 space-y-1">
          <SidebarLink icon={<Home className="w-4 h-4" />} label="Home" active={view === 'dashboard'} onClick={() => setView('dashboard')} />
          <SidebarLink icon={<Plus className="w-4 h-4" />} label="Create" active={view === 'create'} onClick={() => setView('create')} />
          <SidebarLink icon={<RefreshCw className="w-4 h-4" />} label="History" active={view === 'history'} onClick={() => setView('history')} />
        </nav>

        <div className="p-3 border-t border-indigo-50">
          <div className="flex items-center gap-2 p-2 rounded-xl bg-indigo-50/50 mb-2">
            <div className="w-8 h-8 rounded-full bg-white flex items-center justify-center border border-indigo-100 shadow-sm overflow-hidden">
              {user?.photoURL ? <img src={user.photoURL} alt="" className="w-full h-full object-cover" /> : <UserIcon className="w-4 h-4 text-indigo-600" />}
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-base font-bold truncate leading-none mb-1">{user?.displayName || 'Student'}</p>
              <div className="flex items-center gap-2">
                <p className="text-sm text-slate-500 truncate leading-none">Free Plan</p>
                <div className="flex items-center gap-1 px-1.5 py-0.5 bg-amber-50 rounded-full border border-amber-100">
                  <Zap className="w-3 h-3 text-amber-500 fill-amber-500" />
                  <span className="text-[10px] font-black text-amber-600">{profile?.streak || 0}</span>
                </div>
              </div>
            </div>
          </div>
          <button 
            onClick={logout}
            className="w-full flex items-center gap-2 p-2 text-slate-500 hover:text-red-600 hover:bg-red-50 rounded-xl transition-all text-base font-bold uppercase tracking-wider"
          >
            <LogOut className="w-4 h-4" />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <main className="flex-1 relative overflow-x-hidden pb-20 md:pb-0">
        <div className="max-w-2xl mx-auto w-full min-h-full flex flex-col">
          <div className="flex-1 p-4 md:p-6">
            <AnimatePresence mode="wait">
              {view === 'dashboard' && (
                <DashboardView 
                  key="dashboard"
                  plans={plans} 
                  onSelectPlan={(plan) => {
                    setActivePlan(plan);
                    setView('lesson');
                  }} 
                  onCreateNew={() => setView('create')}
                  profile={profile}
                  dailyTasks={dailyTasks}
                  onToggleTask={handleToggleTask}
                  onAddTask={handleAddTask}
                />
              )}
              {view === 'create' && (
                <CreatePlanView 
                  key="create"
                  onPlanCreated={(plan) => {
                    setActivePlan(plan);
                    setView('lesson');
                  }}
                  onCancel={() => setView('dashboard')}
                  isGenerating={isGenerating}
                  setIsGenerating={setIsGenerating}
                  previewPlan={previewPlan}
                  setPreviewPlan={setPreviewPlan}
                />
              )}
              {view === 'lesson' && activePlan && (
                <LessonView 
                  key="lesson"
                  plan={activePlan} 
                  onUpdatePlan={(updatedPlan) => {
                    setActivePlan(updatedPlan);
                  }}
                  onBack={() => setView('dashboard')}
                  handleSpeak={handleSpeak}
                  isSpeaking={isSpeaking}
                  profile={profile}
                  dailyTasks={dailyTasks}
                  onToggleTask={handleToggleTask}
                />
              )}
              {view === 'history' && (
                <HistoryView 
                  key="history"
                  plans={plans} 
                  onSelectPlan={(plan) => {
                    setActivePlan(plan);
                    setView('lesson');
                  }}
                  onDeletePlan={async (id) => {
                    if (window.confirm('Delete this study plan?')) {
                      await deleteDoc(doc(db, 'studyPlans', id));
                    }
                  }}
                />
              )}
            </AnimatePresence>
          </div>
        </div>
      </main>

      {/* Mobile Bottom Navigation */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 bg-white/90 backdrop-blur-xl border-t border-indigo-50 px-6 py-3 flex items-center justify-between z-50 rounded-t-[2rem] shadow-[0_-10px_25px_-5px_rgba(0,0,0,0.05)]">
        <BottomNavItem icon={<Home className="w-6 h-6" />} label="Home" active={view === 'dashboard'} onClick={() => setView('dashboard')} />
        <BottomNavItem icon={<Plus className="w-6 h-6" />} label="Create" active={view === 'create'} onClick={() => setView('create')} />
        <BottomNavItem icon={<RefreshCw className="w-6 h-6" />} label="History" active={view === 'history'} onClick={() => setView('history')} />
        <BottomNavItem 
          icon={
            <div className="relative">
              <Zap className="w-6 h-6" />
              <span className="absolute -top-1 -right-1 bg-amber-500 text-white text-[10px] font-black px-1 rounded-full border border-white">
                {profile?.streak || 0}
              </span>
            </div>
          } 
          label="Streak" 
          active={false} 
          onClick={() => {}} 
        />
      </nav>
    </div>
  );
}

function BottomNavItem({ icon, label, active, onClick }: { icon: React.ReactNode, label: string, active: boolean, onClick: () => void }) {
  return (
    <button 
      onClick={onClick}
      className={cn(
        "flex flex-col items-center gap-1 transition-all duration-300",
        active ? "text-indigo-600 scale-110" : "text-slate-400 hover:text-indigo-400"
      )}
    >
      <div className={cn(
        "p-1 rounded-xl transition-all",
        active && "bg-indigo-50 shadow-sm"
      )}>
        {icon}
      </div>
      <span className="text-base font-bold uppercase tracking-tighter">{label}</span>
    </button>
  );
}

// --- Sub-Views ---

function LoginView({ onLogin }: { onLogin: () => Promise<void> }) {
  const [isLoggingIn, setIsLoggingIn] = useState(false);

  const handleLogin = async () => {
    if (isLoggingIn) return;
    setIsLoggingIn(true);
    try {
      await onLogin();
    } finally {
      setIsLoggingIn(false);
    }
  };

  return (
    <div className="min-h-screen bg-neutral-900 flex items-center justify-center p-4 overflow-hidden relative">
      {/* Background Atmosphere */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <div className="absolute top-[-10%] left-[-10%] w-[40%] h-[40%] bg-neutral-800 rounded-full blur-[120px] opacity-50" />
        <div className="absolute bottom-[-10%] right-[-10%] w-[40%] h-[40%] bg-neutral-800 rounded-full blur-[120px] opacity-50" />
      </div>

      <motion.div 
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        className="max-w-md w-full bg-white rounded-3xl p-8 shadow-2xl relative z-10"
      >
        <div className="flex flex-col items-center text-center mb-10">
          <div className="w-16 h-16 bg-neutral-900 rounded-2xl flex items-center justify-center mb-6 shadow-lg">
            <GraduationCap className="text-white w-10 h-10" />
          </div>
          <h1 className="text-4xl font-black tracking-tight mb-3">StudyFlow</h1>
          <p className="text-neutral-500 leading-relaxed">
            Your personal AI study companion. Transform any textbook into a structured daily learning journey.
          </p>
        </div>

        <button 
          onClick={handleLogin}
          disabled={isLoggingIn}
          className="w-full bg-neutral-900 text-white h-14 rounded-2xl font-bold flex items-center justify-center gap-3 hover:bg-neutral-800 transition-all active:scale-[0.98] shadow-xl disabled:opacity-50"
        >
          {isLoggingIn ? (
            <Loader2 className="w-5 h-5 animate-spin" />
          ) : (
            <img src="https://www.google.com/favicon.ico" className="w-5 h-5" alt="Google" />
          )}
          {isLoggingIn ? 'Connecting...' : 'Continue with Google'}
        </button>

        <p className="mt-8 text-center text-base text-neutral-400 uppercase tracking-widest font-semibold">
          AI-Powered Learning System
        </p>
      </motion.div>
    </div>
  );
}

function SidebarLink({ icon, label, active, onClick }: { icon: React.ReactNode, label: string, active: boolean, onClick: () => void }) {
  return (
    <button 
      onClick={onClick}
      className={cn(
        "w-full flex items-center gap-3 p-3 rounded-xl transition-all font-bold text-base",
        active 
          ? "bg-gradient-brand text-white shadow-lg shadow-indigo-200" 
          : "text-indigo-400 hover:bg-indigo-50 hover:text-indigo-600"
      )}
    >
      {icon}
      {label}
    </button>
  );
}

function DashboardView({ 
  plans, 
  onSelectPlan,
  onCreateNew,
  profile,
  dailyTasks,
  onToggleTask,
  onAddTask
}: { 
  plans: StudyPlan[], 
  onSelectPlan: (p: StudyPlan) => void,
  onCreateNew: () => void,
  profile: UserProfile | null,
  dailyTasks: DailyTask[],
  onToggleTask: (id: string, completed: boolean) => void,
  onAddTask: (title: string) => void
}) {
  const activePlans = plans.filter(p => p.status === 'active');
  const completedPlans = plans.filter(p => p.status === 'completed');
  const totalLessons = plans.reduce((acc, p) => acc + p.lessons.filter(l => l.completed).length, 0);
  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [showCompleted, setShowCompleted] = useState(false);

  const pendingTasks = dailyTasks.filter(t => !t.completed);
  const completedTasks = dailyTasks.filter(t => t.completed);
  const [isTasksCollapsed, setIsTasksCollapsed] = useState(true);

  return (
    <motion.div 
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -20 }}
      className="space-y-6 pb-8"
    >
      {/* Streak & Points Overview */}
      <div className="bg-indigo-950 text-white rounded-3xl p-6 shadow-xl relative overflow-hidden">
        <div className="absolute top-[-20%] right-[-10%] w-40 h-40 bg-indigo-800 rounded-full blur-[60px] opacity-50" />
        <div className="relative z-10 flex items-center justify-between">
          <div className="flex items-center gap-4">
            <div className="w-14 h-14 bg-white/10 backdrop-blur-md rounded-2xl flex items-center justify-center border border-white/20">
              <Trophy className="w-8 h-8 text-amber-400" />
            </div>
            <div>
              <p className="text-indigo-300 text-sm font-bold uppercase tracking-widest">Daily Streak</p>
              <h3 className="text-3xl font-black">{profile?.streak || 0} Days</h3>
            </div>
          </div>
          <div className="text-right">
            <p className="text-indigo-300 text-sm font-bold uppercase tracking-widest">Total Points</p>
            <h3 className="text-2xl font-black text-amber-400">{profile?.totalPoints || 0}</h3>
          </div>
        </div>
      </div>

      {/* Daily Tasks Section */}
      <div className="bg-white border border-indigo-50 rounded-3xl p-6 shadow-sm overflow-hidden">
        <div 
          className="flex items-center justify-between cursor-pointer"
          onClick={() => setIsTasksCollapsed(!isTasksCollapsed)}
        >
          <div>
            <h2 className="text-2xl font-black text-indigo-950">Today's Tasks</h2>
            <p className="text-indigo-400 text-base font-medium">
              {completedTasks.length}/{dailyTasks.length} Completed
            </p>
          </div>
          <div className="flex items-center gap-3">
            <Calendar className="text-indigo-200 w-6 h-6" />
            <motion.div
              animate={{ rotate: isTasksCollapsed ? 180 : 0 }}
              className="p-1 hover:bg-indigo-50 rounded-lg text-indigo-400 transition-colors"
            >
              <ChevronDown className="w-5 h-5" />
            </motion.div>
          </div>
        </div>

        <AnimatePresence>
          {!isTasksCollapsed && (
            <motion.div
              initial={{ height: 0, opacity: 0, marginTop: 0 }}
              animate={{ height: 'auto', opacity: 1, marginTop: 24 }}
              exit={{ height: 0, opacity: 0, marginTop: 0 }}
              className="overflow-hidden"
            >
              <div className="space-y-3 mb-6">
          {pendingTasks.map(task => (
            <div 
              key={task.id}
              onClick={() => {
                setIsTasksCollapsed(true);
                if (task.type === 'study' && task.planId) {
                  const plan = plans.find(p => p.id === task.planId);
                  if (plan) onSelectPlan(plan);
                } else {
                  onToggleTask(task.id, true);
                }
              }}
              className="flex items-center gap-3 p-4 rounded-2xl border bg-white border-indigo-50 hover:border-indigo-200 shadow-sm transition-all cursor-pointer group"
            >
              <div className="w-6 h-6 rounded-lg border-2 border-indigo-100 flex items-center justify-center transition-all group-hover:border-indigo-300">
                <div className="w-2 h-2 rounded-full bg-indigo-600 opacity-0 group-hover:opacity-100 transition-opacity" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-base font-bold truncate text-indigo-950">
                  {task.title}
                </p>
                <p className="text-sm text-indigo-300 capitalize">
                  {task.type === 'study' ? 'Click to start lesson' : 'Tap to complete'}
                </p>
              </div>
              <ChevronRight className="w-4 h-4 text-indigo-200 group-hover:text-indigo-400 transition-colors" />
            </div>
          ))}

          {pendingTasks.length === 0 && dailyTasks.length > 0 && (
            <div className="text-center py-8 bg-indigo-50/30 rounded-2xl border border-dashed border-indigo-100">
              <CheckCircle2 className="w-10 h-10 text-indigo-300 mx-auto mb-2" />
              <p className="text-indigo-600 font-bold">All tasks completed!</p>
              <p className="text-indigo-400 text-sm">Great job keeping up with your studies.</p>
            </div>
          )}

          {dailyTasks.length === 0 && (
            <div className="text-center py-4">
              <p className="text-indigo-400 text-base italic">No tasks for today yet.</p>
            </div>
          )}

          {completedTasks.length > 0 && (
            <div className="mt-4">
              <button 
                onClick={() => setShowCompleted(!showCompleted)}
                className="text-sm font-bold text-indigo-300 hover:text-indigo-500 flex items-center gap-1 transition-colors"
              >
                {showCompleted ? 'Hide' : 'Show'} {completedTasks.length} Completed Tasks
              </button>
              
              {showCompleted && (
                <div className="space-y-2 mt-2">
                  {completedTasks.map(task => (
                    <div 
                      key={task.id}
                      className="flex items-center gap-3 p-3 rounded-xl border border-indigo-50 bg-indigo-50/30 opacity-60"
                    >
                      <div className="w-5 h-5 rounded-lg bg-indigo-600 flex items-center justify-center">
                        <Check className="w-3 h-3 text-white" />
                      </div>
                      <p className="text-sm font-bold text-indigo-400 line-through truncate flex-1">
                        {task.title}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        <div className="flex gap-2">
          <input 
            type="text" 
            value={newTaskTitle}
            onChange={(e) => setNewTaskTitle(e.target.value)}
            placeholder="Add a custom task..."
            className="flex-1 bg-indigo-50 border-none rounded-xl px-4 py-3 text-base font-medium focus:ring-2 focus:ring-indigo-600 placeholder:text-indigo-200"
            onKeyDown={(e) => {
              if (e.key === 'Enter' && newTaskTitle.trim()) {
                onAddTask(newTaskTitle.trim());
                setNewTaskTitle('');
              }
            }}
          />
          <button 
            onClick={() => {
              if (newTaskTitle.trim()) {
                onAddTask(newTaskTitle.trim());
                setNewTaskTitle('');
              }
            }}
            className="bg-indigo-600 text-white p-3 rounded-xl shadow-lg shadow-indigo-200"
          >
            <Plus className="w-6 h-6" />
          </button>
        </div>
      </motion.div>
    )}
  </AnimatePresence>
</div>

      {/* Stats Overview */}
      <div className="grid grid-cols-3 gap-2">
        <StatCard 
          icon={<BookOpen className="w-4 h-4 text-indigo-600" />} 
          label="Active" 
          value={activePlans.length} 
        />
        <StatCard 
          icon={<CheckCircle2 className="w-4 h-4 text-purple-600" />} 
          label="Mastered" 
          value={totalLessons} 
        />
        <StatCard 
          icon={<Trophy className="w-4 h-4 text-pink-600" />} 
          label="Best" 
          value={profile?.bestStreak || 0} 
        />
      </div>

      <div className="flex items-center justify-between">
        <h2 className="text-2xl font-black tracking-tighter text-indigo-950">My Courses</h2>
        <button 
          onClick={onCreateNew}
          className="text-indigo-600 font-bold text-base hover:underline flex items-center gap-1"
        >
          <Plus className="w-4 h-4" />
          Add New
        </button>
      </div>

      {activePlans.length === 0 ? (
        <div className="bg-white border-2 border-dashed border-indigo-100 rounded-3xl p-8 text-center">
          <div className="w-12 h-12 bg-indigo-50 rounded-2xl flex items-center justify-center mx-auto mb-3">
            <BookOpen className="text-indigo-200 w-6 h-6" />
          </div>
          <h3 className="text-xl font-bold mb-1 text-indigo-950">No active plans</h3>
          <p className="text-indigo-400 text-base mb-4">Upload a textbook to start learning.</p>
          <button 
            onClick={onCreateNew}
            className="bg-indigo-600 text-white px-5 py-2.5 rounded-xl font-bold text-base shadow-lg shadow-indigo-200"
          >
            Create Plan
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-3 gap-3">
          {activePlans.map(plan => (
            <motion.div 
              key={plan.id}
              whileTap={{ scale: 0.98 }}
              onClick={() => onSelectPlan(plan)}
              className="bg-white border border-indigo-50 rounded-2xl p-3 shadow-sm hover:shadow-md transition-all cursor-pointer flex flex-col items-center text-center gap-2"
            >
              <div className="w-10 h-10 bg-indigo-50 rounded-xl flex items-center justify-center text-indigo-600">
                <FileText className="w-5 h-5" />
              </div>
              <div className="w-full min-w-0">
                <h3 className="font-bold text-indigo-950 text-base truncate leading-tight">{plan.title}</h3>
                <div className="flex items-center gap-1 mt-1">
                  <div className="flex-1 bg-indigo-50 h-1 rounded-full overflow-hidden">
                    <div 
                      className="bg-indigo-600 h-full rounded-full" 
                      style={{ width: `${(plan.lessons.filter(l => l.completed).length / plan.totalDays) * 100}%` }}
                    />
                  </div>
                  <span className="text-sm font-bold text-indigo-400">
                    {Math.round((plan.lessons.filter(l => l.completed).length / plan.totalDays) * 100)}%
                  </span>
                </div>
              </div>
            </motion.div>
          ))}
        </div>
      )}
    </motion.div>
  );
}

function StatCard({ icon, label, value }: { icon: React.ReactNode, label: string, value: number }) {
  return (
    <div className="bg-white border border-indigo-50 rounded-2xl p-3 shadow-sm flex flex-col items-center text-center gap-1">
      <div className="p-1.5 rounded-lg bg-indigo-50 text-indigo-600">
        {icon}
      </div>
      <p className="text-base font-bold text-indigo-400 uppercase tracking-tighter">{label}</p>
      <p className="text-xl font-black text-indigo-950 leading-none">{value}</p>
    </div>
  );
}

function HistoryView({ 
  plans, 
  onSelectPlan,
  onDeletePlan
}: { 
  plans: StudyPlan[], 
  onSelectPlan: (p: StudyPlan) => void,
  onDeletePlan: (id: string) => void
}) {
  const completedPlans = plans.filter(p => p.status === 'completed');
  const allLessons = plans.flatMap(p => p.lessons.filter(l => l.completed).map(l => ({ ...l, planTitle: p.title, planId: p.id })));
  const sortedLessons = [...allLessons].sort((a, b) => (b.completedAt || 0) - (a.completedAt || 0));

  return (
    <motion.div 
      initial={{ opacity: 0, x: -20 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: 20 }}
      className="space-y-6 pb-8"
    >
      <h2 className="text-3xl font-black tracking-tighter text-indigo-950">Learning History</h2>

      <div className="bg-indigo-600 text-white rounded-3xl p-6 shadow-xl shadow-indigo-200">
        <div className="grid grid-cols-2 gap-6">
          <div>
            <p className="text-3xl font-black">{completedPlans.length}</p>
            <p className="text-indigo-100 text-base font-bold uppercase tracking-widest">Courses Done</p>
          </div>
          <div>
            <p className="text-3xl font-black">{sortedLessons.length}</p>
            <p className="text-indigo-100 text-base font-bold uppercase tracking-widest">Lessons Done</p>
          </div>
        </div>
      </div>

      <div className="space-y-4">
        <h3 className="text-lg font-bold text-indigo-950 flex items-center gap-2">
          <RefreshCw className="w-4 h-4" />
          Recent Activity
        </h3>
        
        {sortedLessons.length === 0 ? (
          <div className="bg-white border border-indigo-50 rounded-2xl p-8 text-center">
            <p className="text-indigo-400 text-base">No activity yet.</p>
          </div>
        ) : (
          <div className="space-y-3">
            {sortedLessons.map((lesson) => (
              <div 
                key={`${lesson.planId}-${lesson.day}`}
                className="bg-white border border-indigo-50 rounded-2xl p-4 flex items-center justify-between shadow-sm"
              >
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 bg-green-50 rounded-xl flex items-center justify-center text-green-600">
                    <CheckCircle2 className="w-5 h-5" />
                  </div>
                  <div>
                    <h4 className="font-bold text-indigo-950 text-base">{lesson.topic}</h4>
                    <p className="text-base text-indigo-400 font-medium">{lesson.planTitle}</p>
                  </div>
                </div>
                <div className="text-right">
                  <p className="text-lg font-black text-indigo-950">{lesson.score}%</p>
                  <button 
                    onClick={() => onDeletePlan(lesson.planId)}
                    className="text-base text-red-400 hover:text-red-600 font-bold"
                  >
                    Delete Plan
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </motion.div>
  );
}

function CreatePlanView({ 
  onPlanCreated,
  onCancel,
  isGenerating,
  setIsGenerating,
  previewPlan,
  setPreviewPlan
}: { 
  onPlanCreated: (plan: StudyPlan) => void,
  onCancel: () => void,
  isGenerating: boolean,
  setIsGenerating: (val: boolean) => void,
  previewPlan: any,
  setPreviewPlan: (plan: any) => void
}) {
  const [text, setText] = useState('');
  const [days, setDays] = useState(7);
  const [isExtracting, setIsExtracting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsExtracting(true);
    setError(null);
    try {
      if (file.type === 'application/pdf') {
        const arrayBuffer = await file.arrayBuffer();
        const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
        let fullText = '';
        for (let i = 1; i <= pdf.numPages; i++) {
          const page = await pdf.getPage(i);
          const textContent = await page.getTextContent();
          const pageText = textContent.items.map((item: any) => item.str).join(' ');
          fullText += pageText + '\n';
        }
        setText(fullText);
      } else if (file.type === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document') {
        const arrayBuffer = await file.arrayBuffer();
        const result = await mammoth.extractRawText({ arrayBuffer });
        setText(result.value);
      } else if (file.type.startsWith('image/')) {
        const worker = await createWorker('eng');
        const ret = await worker.recognize(file);
        setText(ret.data.text);
        await worker.terminate();
      } else {
        const content = await file.text();
        setText(content);
      }
    } catch (err) {
      console.error(err);
      setError('Failed to read file. Please try a different file.');
    } finally {
      setIsExtracting(false);
    }
  };

  const handleGenerate = async () => {
    if (!text) return;
    setIsGenerating(true);
    setError(null);
    try {
      const data = await generateStudyPlan(text, days);
      setPreviewPlan({ ...data, content: text, days });
    } catch (err) {
      console.error(err);
      setError('Failed to generate plan. Please try again.');
    } finally {
      setIsGenerating(false);
    }
  };

  const confirmPlan = async () => {
    if (!previewPlan) return;
    setIsGenerating(true);
    try {
      const lessons: Lesson[] = previewPlan.plan.map((d: any) => ({
        day: d.day,
        topic: d.topic,
        subtopics: d.subtopics,
        content: '',
        quiz: [],
        flashcards: [],
        completed: false
      }));

      const newPlan: Omit<StudyPlan, 'id'> = {
        userId: auth.currentUser?.uid || '',
        title: previewPlan.title,
        category: previewPlan.category,
        totalDays: previewPlan.days,
        currentDay: 1,
        status: 'active',
        createdAt: Date.now(),
        lessons,
        // @ts-ignore
        content: previewPlan.content
      };

      const docRef = await addDoc(collection(db, 'studyPlans'), newPlan);
      onPlanCreated({ id: docRef.id, ...newPlan } as StudyPlan);
    } catch (err) {
      console.error(err);
      setError('Failed to save plan');
    } finally {
      setIsGenerating(false);
    }
  };

  if (previewPlan) {
    return (
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-6 pb-8">
        <div className="flex items-center gap-3">
          <button onClick={() => setPreviewPlan(null)} className="p-2 hover:bg-indigo-50 rounded-xl text-indigo-600">
            <ArrowLeft className="w-5 h-5" />
          </button>
          <h2 className="text-2xl font-black text-indigo-950">Review Plan</h2>
        </div>

        <div className="bg-white border border-indigo-50 rounded-3xl p-6 shadow-sm space-y-4">
          <div className="p-4 bg-indigo-600 text-white rounded-2xl">
            <p className="text-base font-bold uppercase tracking-widest opacity-70">{previewPlan.category}</p>
            <h3 className="text-xl font-black">{previewPlan.title}</h3>
          </div>

          <div className="space-y-3 max-h-[40vh] overflow-y-auto pr-2">
            {previewPlan.plan.map((day: any) => (
              <div key={day.day} className="p-3 bg-indigo-50/50 rounded-xl border border-indigo-100/50">
                <div className="flex items-center gap-3">
                  <span className="w-6 h-6 bg-white rounded-lg flex items-center justify-center text-sm font-black text-indigo-600 shadow-sm">{day.day}</span>
                  <p className="font-bold text-indigo-950 text-base">{day.topic}</p>
                </div>
              </div>
            ))}
          </div>

          <button 
            onClick={confirmPlan}
            disabled={isGenerating}
            className="w-full bg-indigo-600 text-white h-14 rounded-2xl font-bold flex items-center justify-center gap-3 shadow-xl shadow-indigo-200 disabled:opacity-50"
          >
            {isGenerating ? <Loader2 className="w-5 h-5 animate-spin" /> : <Check className="w-5 h-5" />}
            Start Learning
          </button>
        </div>
      </motion.div>
    );
  }

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-6 pb-8">
      <div className="flex items-center gap-3">
        <button onClick={onCancel} className="p-2 hover:bg-indigo-50 rounded-xl text-indigo-600">
          <ArrowLeft className="w-5 h-5" />
        </button>
        <h2 className="text-2xl font-black text-indigo-950">New Course</h2>
      </div>

      <div className="bg-white border border-indigo-50 rounded-3xl p-6 shadow-sm space-y-6 relative overflow-hidden">
        {isGenerating && (
          <div className="absolute inset-0 bg-white/80 backdrop-blur-sm z-50 flex flex-col items-center justify-center text-center p-6">
            <div className="relative mb-8">
              <div className="w-20 h-20 bg-indigo-600 rounded-2xl flex items-center justify-center relative z-10 shadow-xl">
                <Brain className="w-10 h-10 text-white animate-pulse" />
              </div>
              <motion.div 
                animate={{ rotate: -360 }}
                transition={{ duration: 3, repeat: Infinity, ease: "linear" }}
                className="absolute inset-0 border-2 border-indigo-200 rounded-2xl scale-125"
              />
            </div>
            <h3 className="text-xl font-black text-indigo-950 mb-2">Analyzing Textbook</h3>
            <p className="text-indigo-400 text-sm max-w-xs font-medium">
              We're mapping out the core concepts and structuring them into a logical study journey.
            </p>
            <div className="mt-6 flex gap-1.5">
              <span className="w-1.5 h-1.5 bg-indigo-200 rounded-full animate-bounce [animation-delay:-0.3s]" />
              <span className="w-1.5 h-1.5 bg-indigo-400 rounded-full animate-bounce [animation-delay:-0.15s]" />
              <span className="w-1.5 h-1.5 bg-indigo-600 rounded-full animate-bounce" />
            </div>
          </div>
        )}
        <div 
          onClick={() => fileInputRef.current?.click()}
          className="border-2 border-dashed border-indigo-100 rounded-2xl p-8 text-center hover:bg-indigo-50/50 transition-all cursor-pointer"
        >
          <input type="file" ref={fileInputRef} onChange={handleFileUpload} className="hidden" accept=".txt,.pdf,.docx,image/*" />
          <div className="w-12 h-12 bg-indigo-50 text-indigo-600 rounded-xl flex items-center justify-center mx-auto mb-3">
            {isExtracting ? <Loader2 className="w-6 h-6 animate-spin" /> : <Plus className="w-6 h-6" />}
          </div>
          <p className="font-bold text-indigo-950 text-lg">Upload Textbook</p>
          <p className="text-base text-indigo-400 font-bold uppercase tracking-widest mt-1">PDF, DOCX, Images, or Text</p>
        </div>

        <textarea 
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Or paste content here..."
          className="w-full h-32 bg-indigo-50/30 border-none rounded-2xl p-4 focus:ring-2 focus:ring-indigo-600 transition-all resize-none text-base"
        />

        <div className="space-y-3">
          <label className="text-base font-bold text-indigo-400 uppercase tracking-widest">Duration: {days} Days</label>
          <input 
            type="range" min="1" max="30" value={days} 
            onChange={(e) => setDays(parseInt(e.target.value))}
            className="w-full accent-indigo-600"
          />
        </div>

        <button 
          disabled={!text || isGenerating || isExtracting}
          onClick={handleGenerate}
          className="w-full bg-indigo-600 text-white h-14 rounded-2xl font-bold flex items-center justify-center gap-3 shadow-xl shadow-indigo-200 disabled:opacity-50"
        >
          {isGenerating ? <Loader2 className="w-5 h-5 animate-spin" /> : <Brain className="w-5 h-5" />}
          Generate Plan
        </button>
      </div>
    </motion.div>
  );
}

function LessonView({ 
  plan, 
  onUpdatePlan,
  onBack,
  handleSpeak,
  isSpeaking,
  profile,
  dailyTasks,
  onToggleTask
}: { 
  plan: StudyPlan, 
  onUpdatePlan: (p: StudyPlan) => void,
  onBack: () => void,
  handleSpeak: (text: string, preGeneratedBase64?: string) => Promise<void>,
  isSpeaking: boolean,
  profile: UserProfile | null,
  dailyTasks: DailyTask[],
  onToggleTask: (id: string, completed: boolean) => Promise<void>
}) {
  const [isGenerating, setIsGenerating] = useState(false);
  const initialLessonIndex = plan.lessons.findIndex(l => !l.completed);
  const [currentLessonIndex, setCurrentLessonIndex] = useState(initialLessonIndex === -1 ? plan.lessons.length - 1 : initialLessonIndex);
  const lesson = plan.lessons[currentLessonIndex];
  
  const [tab, setTab] = useState<'content' | 'quiz' | 'flashcards'>('content');
  const [quizAnswers, setQuizAnswers] = useState<number[]>([]);
  const [quizSubmitted, setQuizSubmitted] = useState(false);
  const [flashcardIndex, setFlashcardIndex] = useState(0);
  const [isFlipped, setIsFlipped] = useState(false);
  const [currentParagraphIndex, setCurrentParagraphIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const isPlayingRef = useRef(false);
  const [showDayPicker, setShowDayPicker] = useState(false);
  const [audioCache, setAudioCache] = useState<Record<number, string>>({});
  const generatingRef = useRef<Set<number>>(new Set());
  const playbackTimeoutRef = useRef<any>(null);
  const isMountedRef = useRef(true);

  const paragraphs = useMemo(() => {
    if (!lesson.content) return [];
    return lesson.content.split(/\n\n+/).filter(p => p.trim().length > 0);
  }, [lesson.content]);

  // Pre-generate audio for all paragraphs in the background
  useEffect(() => {
    let isCancelled = false;
    
    if (paragraphs.length > 0) {
      setAudioCache({});
      generatingRef.current = new Set();
      
      const preGenerate = async () => {
        for (let i = 0; i < paragraphs.length; i++) {
          if (isCancelled) break;
          if (!generatingRef.current.has(i)) {
            generatingRef.current.add(i);
            try {
              const base64 = await generateElevenLabsSpeech(paragraphs[i]);
              if (isCancelled) break;
              setAudioCache(prev => ({ ...prev, [i]: base64 }));
              // Add a small delay between requests to stay within rate limits
              await new Promise(resolve => setTimeout(resolve, 800));
            } catch (err) {
              if (isCancelled) break;
              console.error(`Failed to pre-generate audio for paragraph ${i}`, err);
              generatingRef.current.delete(i);
              // Wait a bit longer before trying the next one if it failed
              await new Promise(resolve => setTimeout(resolve, 3000));
            }
          }
        }
      };
      preGenerate();
    }
    
    return () => {
      isCancelled = true;
    };
  }, [paragraphs]);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      if (playbackTimeoutRef.current) clearTimeout(playbackTimeoutRef.current);
    };
  }, []);

  useEffect(() => {
    setCurrentParagraphIndex(0);
    setIsPlaying(false);
    isPlayingRef.current = false;
    setQuizAnswers([]);
    setQuizSubmitted(false);
    setFlashcardIndex(0);
    setIsFlipped(false);
  }, [currentLessonIndex]);

  const playParagraph = async (index: number) => {
    if (!isMountedRef.current) return;
    if (playbackTimeoutRef.current) clearTimeout(playbackTimeoutRef.current);
    
    if (index >= paragraphs.length) {
      setIsPlaying(false);
      isPlayingRef.current = false;
      return;
    }
    setCurrentParagraphIndex(index);
    try {
      // Use cached audio if available
      const cachedAudio = audioCache[index];
      await handleSpeak(paragraphs[index], cachedAudio);
      
      if (isPlayingRef.current && currentParagraphIndex === index) {
        // Automatically move to next paragraph after a short delay
        playbackTimeoutRef.current = setTimeout(() => {
          if (isPlayingRef.current) playParagraph(index + 1);
        }, 1000);
      }
    } catch (err) {
      console.error(err);
      setIsPlaying(false);
      isPlayingRef.current = false;
    }
  };

  const togglePlay = () => {
    const nextState = !isPlaying;
    setIsPlaying(nextState);
    isPlayingRef.current = nextState;
    if (nextState) {
      playParagraph(currentParagraphIndex);
    } else {
      if (playbackTimeoutRef.current) clearTimeout(playbackTimeoutRef.current);
      if (isSpeaking) {
        // Stop current audio immediately
        handleSpeak("");
      }
    }
  };

  const onGenerateContent = async () => {
    setIsGenerating(true);
    try {
      // @ts-ignore
      const content = await generateLessonContent(plan.content || "", lesson.topic, lesson.subtopics, lesson.day);
      const updatedPlan = { ...plan };
      updatedPlan.lessons[currentLessonIndex].content = content;
      await updateDoc(doc(db, 'studyPlans', plan.id), { lessons: updatedPlan.lessons });
      onUpdatePlan(updatedPlan);
    } catch (err) {
      console.error(err);
    } finally {
      setIsGenerating(false);
    }
  };

  const onGenerateQuiz = async () => {
    setIsGenerating(true);
    try {
      // @ts-ignore
      const quiz = await generateLessonQuiz(plan.content || "", lesson.topic, lesson.subtopics, lesson.day);
      const updatedPlan = { ...plan };
      updatedPlan.lessons[currentLessonIndex].quiz = quiz;
      await updateDoc(doc(db, 'studyPlans', plan.id), { lessons: updatedPlan.lessons });
      onUpdatePlan(updatedPlan);
    } catch (err) {
      console.error(err);
    } finally {
      setIsGenerating(false);
    }
  };

  const onGenerateFlashcards = async () => {
    setIsGenerating(true);
    try {
      // @ts-ignore
      const flashcards = await generateLessonFlashcards(plan.content || "", lesson.topic, lesson.subtopics, lesson.day);
      const updatedPlan = { ...plan };
      updatedPlan.lessons[currentLessonIndex].flashcards = flashcards;
      await updateDoc(doc(db, 'studyPlans', plan.id), { lessons: updatedPlan.lessons });
      onUpdatePlan(updatedPlan);
    } catch (err) {
      console.error(err);
    } finally {
      setIsGenerating(false);
    }
  };

  const handleQuizSubmit = () => {
    setQuizSubmitted(true);
  };

  const onComplete = async (score: number) => {
    const updatedPlan = { ...plan };
    updatedPlan.lessons[currentLessonIndex].completed = true;
    updatedPlan.lessons[currentLessonIndex].completedAt = Date.now();
    updatedPlan.lessons[currentLessonIndex].score = score;
    
    if (currentLessonIndex === plan.lessons.length - 1) {
      updatedPlan.status = 'completed';
    } else {
      if (updatedPlan.currentDay === currentLessonIndex + 1) {
        updatedPlan.currentDay += 1;
      }
    }
    
    await updateDoc(doc(db, 'studyPlans', plan.id), {
      lessons: updatedPlan.lessons,
      currentDay: updatedPlan.currentDay,
      status: updatedPlan.status
    });

    // Update corresponding daily task if it exists
    const today = new Date().toISOString().split('T')[0];
    const task = dailyTasks.find(t => t.planId === plan.id && t.lessonDay === currentLessonIndex + 1 && t.date === today);
    if (task) {
      await onToggleTask(task.id, true);
    } else {
      if (profile && profile.id) {
        const lastDate = profile.lastCompletionDate ? new Date(profile.lastCompletionDate).toISOString().split('T')[0] : null;
        if (lastDate !== today) {
          let newStreak = 1;
          const yesterday = new Date();
          yesterday.setDate(yesterday.getDate() - 1);
          const yesterdayStr = yesterday.toISOString().split('T')[0];
          
          if (lastDate === yesterdayStr) {
            newStreak = profile.streak + 1;
          }
          
          const updates: any = {
            streak: newStreak,
            lastCompletionDate: Date.now(),
            totalPoints: (profile.totalPoints || 0) + 10
          };
          
          if (newStreak > (profile.bestStreak || 0)) {
            updates.bestStreak = newStreak;
          }
          
          await updateDoc(doc(db, 'users', profile.id), updates);
        }
      }
    }

    onUpdatePlan(updatedPlan);
    if (currentLessonIndex < plan.lessons.length - 1) {
      setCurrentLessonIndex(currentLessonIndex + 1);
    } else {
      onBack();
    }
  };

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-6 pb-8">
      {/* Header with Navigation */}
      <div className="flex items-center justify-between bg-white p-4 rounded-3xl border border-indigo-50 shadow-sm">
        <div className="flex items-center gap-2">
          <button onClick={onBack} className="p-2 hover:bg-indigo-50 rounded-xl text-indigo-600 transition-colors">
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div className="h-6 w-px bg-indigo-100 mx-1" />
          <div className="relative">
            <button 
              onClick={() => setShowDayPicker(!showDayPicker)}
              className="flex items-center gap-2 px-3 py-1.5 bg-indigo-50 text-indigo-600 rounded-xl font-black text-sm uppercase tracking-widest hover:bg-indigo-100 transition-colors"
            >
              Day {lesson.day}
              <ChevronDown className={cn("w-4 h-4 transition-transform", showDayPicker && "rotate-180")} />
            </button>
            
            <AnimatePresence>
              {showDayPicker && (
                <motion.div 
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: 10 }}
                  className="absolute top-full left-0 mt-2 w-48 bg-white border border-indigo-50 rounded-2xl shadow-2xl z-50 max-h-60 overflow-y-auto p-2"
                >
                  {plan.lessons.map((l, idx) => (
                    <button
                      key={idx}
                      onClick={() => {
                        setCurrentLessonIndex(idx);
                        setShowDayPicker(false);
                      }}
                      className={cn(
                        "w-full text-left p-3 rounded-xl text-sm font-bold transition-colors flex items-center justify-between",
                        currentLessonIndex === idx ? "bg-indigo-600 text-white" : "text-indigo-950 hover:bg-indigo-50"
                      )}
                    >
                      Day {l.day}: {l.topic}
                      {l.completed && <Check className={cn("w-3 h-3", currentLessonIndex === idx ? "text-white" : "text-green-500")} />}
                    </button>
                  ))}
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button 
            disabled={currentLessonIndex === 0}
            onClick={() => setCurrentLessonIndex(currentLessonIndex - 1)}
            className="p-2 text-indigo-400 hover:text-indigo-600 disabled:opacity-30 transition-colors"
          >
            <SkipBack className="w-5 h-5" />
          </button>
          <button 
            disabled={currentLessonIndex === plan.lessons.length - 1}
            onClick={() => setCurrentLessonIndex(currentLessonIndex + 1)}
            className="p-2 text-indigo-400 hover:text-indigo-600 disabled:opacity-30 transition-colors"
          >
            <SkipForward className="w-5 h-5" />
          </button>
        </div>
      </div>

      <div className="space-y-2">
        <h1 className="text-3xl font-black text-indigo-950 leading-tight">{lesson.topic}</h1>
        <div className="flex items-center gap-2">
          <span className={cn(
            "px-2 py-0.5 rounded-full text-xs font-black uppercase tracking-widest",
            lesson.completed ? "bg-green-100 text-green-700" : "bg-amber-100 text-amber-700"
          )}>
            {lesson.completed ? "Completed" : "In Progress"}
          </span>
          {lesson.score !== undefined && (
            <span className="px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-700 text-xs font-black">
              Score: {lesson.score}%
            </span>
          )}
        </div>
      </div>

      <div className="flex gap-1 p-1 bg-indigo-50 rounded-2xl">
        {(['content', 'quiz', 'flashcards'] as const).map(t => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={cn(
              "flex-1 py-2 rounded-xl font-bold text-base capitalize transition-all",
              tab === t ? "bg-white text-indigo-600 shadow-sm" : "text-indigo-400"
            )}
          >
            {t}
          </button>
        ))}
      </div>

      <div className="bg-white border border-indigo-50 rounded-[3rem] p-8 shadow-sm min-h-[500px] relative overflow-hidden group">
        {/* Aesthetic Lights/Glows */}
        <div className="absolute -top-24 -left-24 w-64 h-64 bg-indigo-400/10 rounded-full blur-[80px] pointer-events-none" />
        <div className="absolute -bottom-32 -right-32 w-80 h-80 bg-purple-400/10 rounded-full blur-[100px] pointer-events-none" />
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-full h-full bg-indigo-50/5 rounded-full blur-[120px] pointer-events-none" />

        {/* Top Right Audio Control */}
        <div className="absolute top-6 right-8 z-30 flex items-center gap-3">
          <div className="flex items-center gap-2 px-3 py-1.5 bg-indigo-50/50 backdrop-blur-md rounded-full border border-indigo-100/50">
            <Volume2 className={cn("w-3.5 h-3.5", Object.keys(audioCache).length === paragraphs.length ? "text-indigo-600" : "text-indigo-300 animate-pulse")} />
            <span className="text-[10px] font-black text-indigo-400 uppercase tracking-widest">
              {Object.keys(audioCache).length === paragraphs.length ? "Ready" : `${Object.keys(audioCache).length}/${paragraphs.length}`}
            </span>
          </div>
          <button 
            onClick={togglePlay}
            className="w-10 h-10 bg-indigo-600 text-white rounded-full flex items-center justify-center shadow-lg shadow-indigo-200 hover:bg-indigo-700 hover:scale-105 transition-all active:scale-95"
          >
            {isPlaying ? <Pause className="w-5 h-5" /> : <Play className="w-5 h-5 ml-0.5" />}
          </button>
        </div>

        {tab === 'content' && (
          <div className="h-full flex flex-col relative z-10">
            {lesson.content ? (
              <div className="flex-1 flex flex-col relative">
                <div className="relative flex-1">
                  <AnimatePresence mode="wait">
                    <motion.div
                      key={currentParagraphIndex}
                      initial={{ opacity: 0, scale: 0.98, y: 10 }}
                      animate={{ opacity: 1, scale: 1, y: 0 }}
                      exit={{ opacity: 0, scale: 1.02, y: -10 }}
                      transition={{ type: "spring", damping: 30, stiffness: 200 }}
                      onClick={() => {
                        const newIndex = Math.min(paragraphs.length - 1, currentParagraphIndex + 1);
                        if (newIndex !== currentParagraphIndex) {
                          setCurrentParagraphIndex(newIndex);
                          if (isPlayingRef.current) playParagraph(newIndex);
                        }
                      }}
                      className="min-h-[350px] flex flex-col justify-center p-4 cursor-pointer select-none"
                    >
                      <div className="prose prose-indigo prose-lg max-w-none relative z-10 mx-auto text-center">
                        <ReactMarkdown 
                          remarkPlugins={[remarkMath]} 
                          rehypePlugins={[rehypeKatex]}
                        >
                          {paragraphs[currentParagraphIndex]}
                        </ReactMarkdown>
                      </div>
                    </motion.div>
                  </AnimatePresence>

                  {/* Navigation Arrows Across */}
                  <div className="absolute inset-y-0 left-0 flex items-center pointer-events-none">
                    <button 
                      onClick={(e) => {
                        e.stopPropagation();
                        const newIndex = Math.max(0, currentParagraphIndex - 1);
                        setCurrentParagraphIndex(newIndex);
                        if (isPlayingRef.current) playParagraph(newIndex);
                      }}
                      disabled={currentParagraphIndex === 0}
                      className="p-2 text-indigo-200 hover:text-indigo-600 disabled:opacity-0 transition-all pointer-events-auto active:scale-90"
                    >
                      <ChevronLeft className="w-8 h-8" />
                    </button>
                  </div>
                  <div className="absolute inset-y-0 right-0 flex items-center pointer-events-none">
                    <button 
                      onClick={(e) => {
                        e.stopPropagation();
                        const newIndex = Math.min(paragraphs.length - 1, currentParagraphIndex + 1);
                        setCurrentParagraphIndex(newIndex);
                        if (isPlayingRef.current) playParagraph(newIndex);
                      }}
                      disabled={currentParagraphIndex === paragraphs.length - 1}
                      className="p-2 text-indigo-200 hover:text-indigo-600 disabled:opacity-0 transition-all pointer-events-auto active:scale-90"
                    >
                      <ChevronRight className="w-8 h-8" />
                    </button>
                  </div>
                </div>

                {/* Bottom Navigation Buttons */}
                <div className="flex items-center justify-between mt-auto pt-4 relative z-20">
                  <button 
                    onClick={() => {
                      const newIndex = Math.max(0, currentParagraphIndex - 1);
                      setCurrentParagraphIndex(newIndex);
                      if (isPlayingRef.current) playParagraph(newIndex);
                    }}
                    disabled={currentParagraphIndex === 0}
                    className="flex items-center gap-1 text-[10px] font-black text-indigo-300 hover:text-indigo-600 uppercase tracking-widest transition-colors disabled:opacity-0"
                  >
                    <ChevronLeft className="w-3 h-3" />
                    Prev
                  </button>

                  {/* Progress Indicator */}
                  <div className="bg-indigo-50/50 px-3 py-1 rounded-full border border-indigo-100/50">
                    <p className="text-[10px] font-black text-indigo-400 uppercase tracking-widest">
                      {currentParagraphIndex + 1} / {paragraphs.length}
                    </p>
                  </div>

                  <button 
                    onClick={() => {
                      const newIndex = Math.min(paragraphs.length - 1, currentParagraphIndex + 1);
                      setCurrentParagraphIndex(newIndex);
                      if (isPlayingRef.current) playParagraph(newIndex);
                    }}
                    disabled={currentParagraphIndex === paragraphs.length - 1}
                    className="flex items-center gap-1 text-[10px] font-black text-indigo-300 hover:text-indigo-600 uppercase tracking-widest transition-colors disabled:opacity-0"
                  >
                    Next
                    <ChevronRight className="w-3 h-3" />
                  </button>
                </div>

                {/* Completion Button */}
                {currentParagraphIndex === paragraphs.length - 1 && !lesson.completed && (
                  <div className="mt-6 flex justify-center">
                    <motion.button 
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      whileHover={{ scale: 1.05 }}
                      whileTap={{ scale: 0.95 }}
                      onClick={() => onComplete(100)}
                      className="px-8 py-3 bg-indigo-600 text-white rounded-2xl font-black text-sm uppercase tracking-widest shadow-xl shadow-indigo-200 flex items-center gap-2"
                    >
                      <Trophy className="w-4 h-4 text-amber-400" />
                      Complete Lesson
                    </motion.button>
                  </div>
                )}
              </div>
            ) : (
              <div className="flex flex-col items-center justify-center py-20 text-center">
                <div className="relative mb-10">
                  <div className="w-24 h-24 bg-indigo-50 rounded-full flex items-center justify-center relative z-10">
                    <Brain className="w-10 h-10 text-indigo-600 animate-pulse" />
                  </div>
                  <motion.div 
                    animate={{ rotate: 360 }}
                    transition={{ duration: 4, repeat: Infinity, ease: "linear" }}
                    className="absolute inset-0 border-4 border-dashed border-indigo-200 rounded-full scale-125"
                  />
                  <motion.div 
                    animate={{ scale: [1, 1.2, 1] }}
                    transition={{ duration: 2, repeat: Infinity }}
                    className="absolute inset-0 bg-indigo-400/10 rounded-full blur-2xl -z-10"
                  />
                </div>
                <h3 className="text-2xl font-black text-indigo-950 mb-3">Crafting Your Lesson</h3>
                <div className="w-full max-w-xs bg-indigo-50 h-2 rounded-full overflow-hidden mb-4">
                  <motion.div 
                    initial={{ width: "0%" }}
                    animate={{ width: "100%" }}
                    transition={{ duration: 15, repeat: Infinity }}
                    className="bg-indigo-600 h-full rounded-full"
                  />
                </div>
                <p className="text-indigo-400 text-base max-w-xs font-medium">
                  Our AI is analyzing the textbook and structuring the content for optimal learning. This usually takes 10-20 seconds.
                </p>
                <div className="mt-8 flex gap-2">
                  <span className="w-2 h-2 bg-indigo-200 rounded-full animate-bounce [animation-delay:-0.3s]" />
                  <span className="w-2 h-2 bg-indigo-400 rounded-full animate-bounce [animation-delay:-0.15s]" />
                  <span className="w-2 h-2 bg-indigo-600 rounded-full animate-bounce" />
                </div>
              </div>
            )}
          </div>
        )}

        {tab === 'quiz' && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-6 relative z-10">
            {lesson.quiz && lesson.quiz.length > 0 ? (
              <>
                {lesson.quiz.map((q, idx) => {
                  const isAnswered = quizAnswers[idx] !== undefined;
                  const isCorrect = isAnswered && quizAnswers[idx] === q.correctAnswer;

                  return (
                    <div key={idx} className="bg-indigo-50/50 p-4 rounded-2xl border border-indigo-100/50">
                      <h3 className="text-lg font-bold text-indigo-950 mb-4">
                        {idx + 1}. <ReactMarkdown remarkPlugins={[remarkMath]} rehypePlugins={[rehypeKatex]} components={{ p: 'span' }}>{q.question}</ReactMarkdown>
                      </h3>
                      <div className="space-y-2">
                        {q.options.map((opt, optIdx) => (
                          <button
                            key={optIdx}
                            disabled={isAnswered}
                            onClick={() => {
                              const newAnswers = [...quizAnswers];
                              newAnswers[idx] = optIdx;
                              setQuizAnswers(newAnswers);
                            }}
                            className={cn(
                              "w-full p-3 rounded-xl text-left border-2 transition-all font-bold text-base",
                              quizAnswers[idx] === optIdx 
                                ? "border-indigo-600 bg-white" 
                                : "border-transparent bg-white/50 hover:bg-white",
                              isAnswered && optIdx === q.correctAnswer && "border-green-500 bg-green-50 text-green-700",
                              isAnswered && quizAnswers[idx] === optIdx && optIdx !== q.correctAnswer && "border-red-500 bg-red-50 text-red-700"
                            )}
                          >
                            <div className="flex items-center justify-between">
                              <ReactMarkdown remarkPlugins={[remarkMath]} rehypePlugins={[rehypeKatex]} components={{ p: 'span' }}>{opt}</ReactMarkdown>
                              {isAnswered && optIdx === q.correctAnswer && <CheckCircle2 className="w-4 h-4 text-green-500" />}
                              {isAnswered && quizAnswers[idx] === optIdx && optIdx !== q.correctAnswer && <X className="w-4 h-4 text-red-500" />}
                            </div>
                          </button>
                        ))}
                      </div>
                      {isAnswered && (
                        <div className={cn(
                          "mt-4 p-3 rounded-xl text-base font-bold border-l-4",
                          isCorrect ? "bg-green-50 text-green-800 border-green-500" : "bg-red-50 text-red-800 border-red-500"
                        )}>
                          <p className="mb-1">{isCorrect ? "Correct!" : "Incorrect"}</p>
                          <ReactMarkdown remarkPlugins={[remarkMath]} rehypePlugins={[rehypeKatex]}>{q.explanation}</ReactMarkdown>
                        </div>
                      )}
                    </div>
                  );
                })}

                {!quizSubmitted ? (
                  <button 
                    disabled={quizAnswers.filter(a => a !== undefined).length < lesson.quiz.length}
                    onClick={handleQuizSubmit}
                    className="w-full bg-indigo-600 text-white py-4 rounded-2xl text-lg font-bold shadow-xl shadow-indigo-200 disabled:opacity-50"
                  >
                    Submit Quiz
                  </button>
                ) : (
                  <div className="bg-indigo-950 text-white p-6 rounded-3xl text-center shadow-2xl">
                    <Trophy className="w-10 h-10 text-amber-400 mx-auto mb-3" />
                    <h3 className="text-2xl font-black mb-1">Quiz Complete!</h3>
                    <p className="text-indigo-400 text-lg mb-4">
                      You scored {Math.round((lesson.quiz.reduce((acc, q, idx) => acc + (quizAnswers[idx] === q.correctAnswer ? 1 : 0), 0) / lesson.quiz.length) * 100)}%
                    </p>
                    <button 
                      onClick={() => onComplete(Math.round((lesson.quiz.reduce((acc, q, idx) => acc + (quizAnswers[idx] === q.correctAnswer ? 1 : 0), 0) / lesson.quiz.length) * 100))}
                      className="bg-white text-indigo-950 px-6 py-2 rounded-xl font-bold hover:bg-indigo-50 transition-all text-lg"
                    >
                      Finish Lesson
                    </button>
                  </div>
                )}
              </>
            ) : (
              <div className="flex flex-col items-center justify-center py-12 text-center">
                <div className="w-12 h-12 bg-indigo-50 rounded-2xl flex items-center justify-center mb-4">
                  <Brain className="text-indigo-200 w-6 h-6" />
                </div>
                <h3 className="text-lg font-bold text-indigo-950">No quiz yet</h3>
                <p className="text-base text-indigo-400 mb-6">Generate a quiz to test your knowledge.</p>
                <button 
                  disabled={isGenerating}
                  onClick={onGenerateQuiz}
                  className="bg-indigo-600 text-white px-6 py-3 rounded-xl font-bold text-base shadow-lg shadow-indigo-200 disabled:opacity-50 flex items-center gap-2"
                >
                  {isGenerating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
                  Generate Quiz
                </button>
              </div>
            )}
          </motion.div>
        )}

        {tab === 'flashcards' && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="flex flex-col items-center relative z-10">
            {lesson.flashcards && lesson.flashcards.length > 0 ? (
              <>
                <div className="w-full max-w-sm perspective-1000 h-[250px]">
                  <motion.div
                    animate={{ rotateY: isFlipped ? 180 : 0 }}
                    transition={{ duration: 0.6, type: 'spring', stiffness: 260, damping: 20 }}
                    onClick={() => setIsFlipped(!isFlipped)}
                    className="relative w-full h-full cursor-pointer preserve-3d"
                  >
                    {/* Front */}
                    <div className="absolute inset-0 backface-hidden bg-white border-2 border-indigo-50 rounded-3xl p-6 flex flex-col items-center justify-center text-center shadow-xl">
                      <span className="text-base font-bold text-indigo-300 uppercase tracking-widest mb-3">Question</span>
                      <div className="text-xl font-bold text-indigo-950">
                        <ReactMarkdown remarkPlugins={[remarkMath]} rehypePlugins={[rehypeKatex]}>{lesson.flashcards[flashcardIndex].front}</ReactMarkdown>
                      </div>
                      <p className="mt-8 text-indigo-300 text-base font-bold">Tap to flip</p>
                    </div>
                    {/* Back */}
                    <div className="absolute inset-0 backface-hidden bg-indigo-600 text-white rounded-3xl p-6 flex flex-col items-center justify-center text-center shadow-xl rotate-y-180">
                      <span className="text-base font-bold text-indigo-200 uppercase tracking-widest mb-3">Answer</span>
                      <div className="text-xl font-bold">
                        <ReactMarkdown remarkPlugins={[remarkMath]} rehypePlugins={[rehypeKatex]}>{lesson.flashcards[flashcardIndex].back}</ReactMarkdown>
                      </div>
                      <p className="mt-8 text-indigo-200 text-base font-bold">Tap to flip back</p>
                    </div>
                  </motion.div>
                </div>

                <div className="flex items-center gap-8 mt-8">
                  <button 
                    disabled={flashcardIndex === 0}
                    onClick={() => {
                      setFlashcardIndex(prev => prev - 1);
                      setIsFlipped(false);
                    }}
                    className="p-3 bg-white rounded-full shadow-md hover:bg-indigo-50 disabled:opacity-30 transition-all text-indigo-600"
                  >
                    <ArrowLeft className="w-5 h-5" />
                  </button>
                  <span className="font-bold text-indigo-400 text-lg">
                    {flashcardIndex + 1} / {lesson.flashcards.length}
                  </span>
                  <button 
                    disabled={flashcardIndex === lesson.flashcards.length - 1}
                    onClick={() => {
                      setFlashcardIndex(prev => prev + 1);
                      setIsFlipped(false);
                    }}
                    className="p-3 bg-white rounded-full shadow-md hover:bg-indigo-50 disabled:opacity-30 transition-all text-indigo-600"
                  >
                    <ArrowRight className="w-5 h-5" />
                  </button>
                </div>
              </>
            ) : (
              <div className="flex flex-col items-center justify-center py-12 text-center">
                <div className="w-12 h-12 bg-indigo-50 rounded-2xl flex items-center justify-center mb-4">
                  <Brain className="text-indigo-200 w-6 h-6" />
                </div>
                <h3 className="text-lg font-bold text-indigo-950">No flashcards yet</h3>
                <p className="text-base text-indigo-400 mb-6">Generate flashcards to help you memorize.</p>
                <button 
                  disabled={isGenerating}
                  onClick={onGenerateFlashcards}
                  className="bg-indigo-600 text-white px-6 py-3 rounded-xl font-bold text-base shadow-lg shadow-indigo-200 disabled:opacity-50 flex items-center gap-2"
                >
                  {isGenerating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
                  Generate Flashcards
                </button>
              </div>
            )}
          </motion.div>
        )}
      </div>
    </motion.div>
  );
}
