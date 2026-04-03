/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

// Use import.meta.env for Vite environment variables
const ELEVENLABS_API_KEY = (import.meta.env.VITE_ELEVENLABS_API_KEY as string) || "sk_4eecc746612203b4a77bf0399c43356fba3af4237cf1543a";
const DEFAULT_VOICE_ID = "pNInz6obpgmqS7u77vS9"; // Josh

export const generateElevenLabsSpeech = async (text: string): Promise<string> => {
  try {
    const response = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${DEFAULT_VOICE_ID}`, {
      method: 'POST',
      headers: {
        'xi-api-key': ELEVENLABS_API_KEY,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        text: text.substring(0, 5000), // ElevenLabs has limits
        model_id: "eleven_multilingual_v2", // More robust model
        voice_settings: {
          stability: 0.5,
          similarity_boost: 0.75,
        },
      }),
    });

    if (!response.ok) {
      let errorDetail = "";
      try {
        const errorData = await response.json();
        errorDetail = JSON.stringify(errorData);
        console.error("ElevenLabs API error detail:", errorData);
      } catch (e) {
        errorDetail = response.statusText || "Unknown error";
      }
      throw new Error(`ElevenLabs API error (${response.status}): ${errorDetail}`);
    }

    const arrayBuffer = await response.arrayBuffer();
    const base64 = btoa(
      new Uint8Array(arrayBuffer).reduce((data, byte) => data + String.fromCharCode(byte), '')
    );
    return base64;
  } catch (error: any) {
    console.error("ElevenLabs Speech Generation Error:", error);
    throw error;
  }
};
