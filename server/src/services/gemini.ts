import { GoogleGenAI, type Content, type FunctionDeclaration } from '@google/genai';
import type { Config } from '../config.js';

export interface GeminiClient {
  readonly available: boolean;
  generate(
    history: Content[],
    tools: FunctionDeclaration[],
    system: string,
    signal: AbortSignal,
  ): Promise<Content>;
}
export const offlineGemini: GeminiClient = {
  available: false,
  async generate() {
    throw new Error('Gemini is unavailable');
  },
};

export function createGeminiClient(config: Config): GeminiClient {
  const project = config.GOOGLE_CLOUD_PROJECT || config.GCP_PROJECT_ID;
  const options = config.GOOGLE_GENAI_USE_VERTEXAI
    ? project && { vertexai: true, project, location: config.GOOGLE_CLOUD_LOCATION }
    : config.GEMINI_API_KEY && { vertexai: false, apiKey: config.GEMINI_API_KEY };
  if (!options) return offlineGemini;
  const sdk = new GoogleGenAI({ ...options, httpOptions: { timeout: 8000 } });
  return {
    available: true,
    async generate(contents, declarations, systemInstruction, signal) {
      const response = await sdk.models.generateContent({
        model: config.GEMINI_MODEL,
        contents,
        config: {
          systemInstruction,
          tools: [{ functionDeclarations: declarations }],
          abortSignal: signal,
        },
      });
      const reply = response.candidates?.[0]?.content;
      if (!reply?.parts?.length) throw new Error('Empty Gemini response');
      return reply;
    },
  };
}
