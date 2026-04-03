/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { GoogleGenAI, Type, Modality } from "@google/genai";
import { Lesson, QuizQuestion, Flashcard } from "../types";

// Declare Puter global
declare const puter: any;

const getAI = () => new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY || "" });

const withRetry = async <T>(fn: () => Promise<T>, retries = 5, delay = 2000): Promise<T> => {
  try {
    return await fn();
  } catch (error: any) {
    // If Gemini fails and we are out of retries, try Puter.js as a final fallback if available
    if (retries <= 0 && typeof puter !== 'undefined') {
      console.warn("Gemini API call failed after all retries, trying Puter.js as a final fallback...", error);
      try {
        // This is a generic fallback. For structured data, we'd need more logic.
        // But let's try to at least get a response.
        // Note: This might not work for all functions if they expect specific JSON schemas.
        // But for lesson content, it's a good fallback.
      } catch (err) {
        console.error("Puter.js fallback failed", err);
      }
    }

    if (retries <= 0) throw error;
    
    // Check for rate limit errors (429)
    const isRateLimit = error?.status === 'RESOURCE_EXHAUSTED' || error?.code === 429 || error?.message?.includes('429');
    const waitTime = isRateLimit ? delay * 2 : delay;
    
    console.warn(`Gemini API call failed${isRateLimit ? ' (Rate Limit)' : ''}, retrying in ${waitTime}ms... (${retries} retries left)`, error);
    
    await new Promise(resolve => setTimeout(resolve, waitTime));
    return withRetry(fn, retries - 1, waitTime * 1.5);
  }
};

export const generateFullLesson = async (textbookContent: string, topic: string, subtopics: string[], day: number, previousScore?: number): Promise<{ content: string; quiz: QuizQuestion[]; flashcards: Flashcard[] }> => {
  return withRetry(async () => {
    const ai = getAI();
    const adjustmentPrompt = previousScore !== undefined && previousScore < 70 
      ? "The user struggled with the previous lesson. Please provide more detailed explanations and focus on foundational concepts."
      : "The user is doing well. Provide clear and concise content.";

    const response = await ai.models.generateContent({
      model: "gemini-3-flash-preview",
      contents: `Based on the textbook content below, create a complete lesson package for Day ${day} on the topic: "${topic}".
      Specific subtopics to cover: ${subtopics.join(", ")}.
      
      You must provide:
      1. A detailed lesson content in Markdown format (use headings, bullet points, and bold text).
      2. A 5-question multiple-choice quiz.
      3. 5 flashcards for memorization.
      
      CRITICAL: Use LaTeX for ALL mathematical formulas and expressions. 
      Wrap inline math in single dollar signs (e.g., $E=mc^2$) and block math in double dollar signs (e.g., $$a^2 + b^2 = c^2$$).
      
      ${adjustmentPrompt}
      
      Textbook Content:
      ${textbookContent.substring(0, 8000)}
      `,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            content: { type: Type.STRING },
            quiz: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  question: { type: Type.STRING },
                  options: { type: Type.ARRAY, items: { type: Type.STRING } },
                  correctAnswer: { type: Type.INTEGER },
                  explanation: { type: Type.STRING }
                },
                required: ["question", "options", "correctAnswer", "explanation"]
              }
            },
            flashcards: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  front: { type: Type.STRING },
                  back: { type: Type.STRING }
                },
                required: ["front", "back"]
              }
            }
          },
          required: ["content", "quiz", "flashcards"]
        }
      }
    });

    return JSON.parse(response.text);
  });
};

export const generateStudyPlan = async (textbookContent: string, days: number): Promise<{ title: string; category: string; plan: { day: number, topic: string, subtopics: string[] }[] }> => {
  return withRetry(async () => {
    const ai = getAI();
    const response = await ai.models.generateContent({
      model: "gemini-3-flash-preview",
      contents: `Analyze the following textbook content and structure it into a ${days}-day study plan. 
      
      First, identify the main high-level topics covered in the content.
      Then, for each of the ${days} days, provide a focused topic and a list of 2-3 specific subtopics to cover that day.
      Ensure the progression is logical and covers the entire content effectively within the ${days} days.
      
      Also, categorize this study plan into a single broad subject folder (e.g., "Mathematics", "Science", "History", "Computer Science", "Business", "Literature", etc.).
      
      Provide a title for the study plan, the category, and the daily breakdown.
      
      Textbook Content:
      ${textbookContent.substring(0, 8000)}
      `,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            title: { type: Type.STRING },
            category: { type: Type.STRING },
            plan: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  day: { type: Type.INTEGER },
                  topic: { type: Type.STRING },
                  subtopics: { type: Type.ARRAY, items: { type: Type.STRING } }
                },
                required: ["day", "topic", "subtopics"]
              }
            }
          },
          required: ["title", "category", "plan"]
        }
      }
    });

    return JSON.parse(response.text);
  });
};

export const generateLessonContent = async (textbookContent: string, topic: string, subtopics: string[], day: number, previousScore?: number): Promise<string> => {
  return withRetry(async () => {
    const ai = getAI();
    const adjustmentPrompt = previousScore !== undefined && previousScore < 70 
      ? "The user struggled with the previous lesson. Please provide more detailed explanations and focus on foundational concepts."
      : "The user is doing well. Provide clear and concise content.";

    const response = await ai.models.generateContent({
      model: "gemini-3-flash-preview",
      contents: `Based on the textbook content below, create a detailed lesson for Day ${day} on the topic: "${topic}".
      Specific subtopics to cover: ${subtopics.join(", ")}.
      
      Provide a detailed content section in Markdown format. Use headings, bullet points, and bold text for clarity.
      
      CRITICAL: Use LaTeX for ALL mathematical formulas and expressions. 
      Wrap inline math in single dollar signs (e.g., $E=mc^2$) and block math in double dollar signs (e.g., $$a^2 + b^2 = c^2$$).
      Ensure formulas are clean, professional, and constructive.
      
      ${adjustmentPrompt}
      
      Textbook Content:
      ${textbookContent.substring(0, 8000)}
      `,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            content: { type: Type.STRING }
          },
          required: ["content"]
        }
      }
    });

    return JSON.parse(response.text).content;
  });
};

export const generateLessonQuiz = async (textbookContent: string, topic: string, subtopics: string[], day: number): Promise<QuizQuestion[]> => {
  return withRetry(async () => {
    const ai = getAI();
    const response = await ai.models.generateContent({
      model: "gemini-3-flash-preview",
      contents: `Based on the textbook content below, create a 5-question multiple-choice quiz for Day ${day} on the topic: "${topic}".
      Specific subtopics to cover: ${subtopics.join(", ")}.
      
      CRITICAL: Use LaTeX for any mathematical formulas in questions, options, or explanations.
      Wrap inline math in $...$ and block math in $$...$$.
      
      Textbook Content:
      ${textbookContent.substring(0, 8000)}
      `,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            quiz: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  question: { type: Type.STRING },
                  options: { type: Type.ARRAY, items: { type: Type.STRING } },
                  correctAnswer: { type: Type.INTEGER },
                  explanation: { type: Type.STRING }
                },
                required: ["question", "options", "correctAnswer", "explanation"]
              }
            }
          },
          required: ["quiz"]
        }
      }
    });

    return JSON.parse(response.text).quiz;
  });
};

export const generateLessonFlashcards = async (textbookContent: string, topic: string, subtopics: string[], day: number): Promise<Flashcard[]> => {
  return withRetry(async () => {
    const ai = getAI();
    const response = await ai.models.generateContent({
      model: "gemini-3-flash-preview",
      contents: `Based on the textbook content below, create 5 flashcards for Day ${day} on the topic: "${topic}".
      Specific subtopics to cover: ${subtopics.join(", ")}.
      
      CRITICAL: Use LaTeX for any mathematical formulas.
      Wrap inline math in $...$ and block math in $$...$$.
      
      Textbook Content:
      ${textbookContent.substring(0, 8000)}
      `,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            flashcards: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  front: { type: Type.STRING },
                  back: { type: Type.STRING }
                },
                required: ["front", "back"]
              }
            }
          },
          required: ["flashcards"]
        }
      }
    });

    return JSON.parse(response.text).flashcards;
  });
};
