/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

// Declare Puter global
declare const puter: any;

/**
 * Generates content using Puter.js AI (free)
 */
export const generateFreeAIContent = async (prompt: string): Promise<string> => {
  if (typeof puter !== 'undefined') {
    try {
      const response = await puter.ai.chat(prompt);
      // Puter's response is a string or an object with a message
      return typeof response === 'string' ? response : response.message.content;
    } catch (err) {
      console.error("Puter.js AI failed", err);
      throw err;
    }
  }
  throw new Error("Puter.js not available");
};
