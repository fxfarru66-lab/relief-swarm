import {
  FunctionCallingConfigMode,
  GoogleGenAI,
  type Content,
  type FunctionDeclaration,
  type Schema,
} from '@google/genai';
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

/** Create a client that requests dispatch tool calls from the configured Gemini model. */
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
          // Let Gemini choose between calling an agent tool and answering in text.
          toolConfig: { functionCallingConfig: { mode: FunctionCallingConfigMode.AUTO } },
          abortSignal: signal,
        },
      });
      const reply = response.candidates?.[0]?.content;
      if (!reply?.parts?.length) throw new Error('Empty Gemini response');
      return reply;
    },
  };
}

/** Gemini constrained to reply with JSON that matches a response schema. */
export interface GeminiJsonModel {
  readonly available: boolean;
  generateJson(
    prompt: string,
    schema: Schema,
    system: string,
    signal: AbortSignal,
  ): Promise<unknown>;
}
export const offlineJsonModel: GeminiJsonModel = {
  available: false,
  async generateJson() {
    throw new Error('Gemini is unavailable');
  },
};

/** Create a Gemini model client that requests JSON matching a supplied schema. */
export function createGeminiJsonModel(config: Config): GeminiJsonModel {
  const project = config.GOOGLE_CLOUD_PROJECT || config.GCP_PROJECT_ID;
  const options = config.GOOGLE_GENAI_USE_VERTEXAI
    ? project && { vertexai: true, project, location: config.GOOGLE_CLOUD_LOCATION }
    : config.GEMINI_API_KEY && { vertexai: false, apiKey: config.GEMINI_API_KEY };
  if (!options) return offlineJsonModel;
  const sdk = new GoogleGenAI({ ...options, httpOptions: { timeout: 8000 } });
  return {
    available: true,
    async generateJson(prompt, responseSchema, systemInstruction, signal) {
      const response = await sdk.models.generateContent({
        model: config.GEMINI_MODEL,
        contents: prompt,
        config: {
          systemInstruction,
          responseMimeType: 'application/json',
          responseSchema,
          temperature: 0.2,
          abortSignal: signal,
        },
      });
      if (!response.text) throw new Error('Empty Gemini response');
      return JSON.parse(response.text) as unknown;
    },
  };
}
