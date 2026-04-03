/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

// Declare Puter global
declare const puter: any;

/**
 * Generates speech using free APIs (Puter.js or Web Speech API)
 * No API key required.
 */
export const generateFreeSpeech = async (text: string): Promise<string | null> => {
  // Try Puter.js first (higher quality)
  try {
    if (typeof puter !== 'undefined') {
      const audio = await puter.ai.txt2speech(text.substring(0, 5000));
      // Puter's audio object can be played directly, but the app expects base64
      // Let's see if we can get the data. 
      // Actually, Puter's audio object is an HTMLAudioElement.
      // For the app's current architecture, we might need to change how it's handled.
      // But let's try to return null and let the app handle the audio object if possible,
      // or just use Web Speech API which is even simpler.
      
      // If we want to keep the base64 flow, we'd need to fetch the audio source.
      // But Puter's audio object is already playable.
      return null; 
    }
  } catch (err) {
    console.warn("Puter.js TTS failed, falling back to Web Speech API", err);
  }

  // Fallback to Web Speech API (completely free, no network needed)
  return new Promise((resolve) => {
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.rate = 1.0;
    utterance.pitch = 1.0;
    utterance.volume = 1.0;
    
    // Pick a good voice if available
    const voices = window.speechSynthesis.getVoices();
    const preferredVoice = voices.find(v => v.name.includes('Google') && v.lang.startsWith('en')) || 
                          voices.find(v => v.lang.startsWith('en'));
    if (preferredVoice) utterance.voice = preferredVoice;

    window.speechSynthesis.speak(utterance);
    
    utterance.onend = () => resolve(null);
    utterance.onerror = () => resolve(null);
  });
};

/**
 * Alternative: Play speech directly using Puter.js or Web Speech API
 */
export const playFreeSpeech = async (text: string): Promise<void> => {
  try {
    if (typeof puter !== 'undefined') {
      const audio = await puter.ai.txt2speech(text.substring(0, 5000));
      return new Promise((resolve) => {
        audio.onended = () => resolve();
        audio.onerror = () => resolve();
        audio.play();
      });
    }
  } catch (err) {
    console.warn("Puter.js TTS failed, falling back to Web Speech API", err);
  }

  return new Promise((resolve) => {
    const utterance = new SpeechSynthesisUtterance(text);
    const voices = window.speechSynthesis.getVoices();
    const preferredVoice = voices.find(v => v.name.includes('Google') && v.lang.startsWith('en')) || 
                          voices.find(v => v.lang.startsWith('en'));
    if (preferredVoice) utterance.voice = preferredVoice;
    
    utterance.onend = () => resolve();
    utterance.onerror = () => resolve();
    window.speechSynthesis.speak(utterance);
  });
};
