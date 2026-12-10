import { beforeEach, expect, it, vi } from 'vitest';
import { readConfig } from '../src/config.js';
import { createGeminiClient } from '../src/services/gemini.js';
import { coordinatorTools, systemPrompt } from '../src/agents/prompts.js';

const { init, generateContent } = vi.hoisted(() => ({ init: vi.fn(), generateContent: vi.fn() }));
vi.mock('@google/genai', () => ({
  FunctionCallingConfigMode: { AUTO: 'AUTO' },
  GoogleGenAI: class {
    models = { generateContent };
    constructor(options: unknown) {
      init(options);
    }
  },
}));
beforeEach(() => {
  vi.clearAllMocks();
});
it.each([
  [{ GEMINI_API_KEY: 'mock' }, { vertexai: false, apiKey: 'mock' }, 'gemini-3.5-flash-lite'],
  [
    {
      GOOGLE_GENAI_USE_VERTEXAI: 'true',
      GCP_PROJECT_ID: 'test-project',
      GOOGLE_CLOUD_LOCATION: 'global',
      GEMINI_MODEL: 'test-model',
    },
    { vertexai: true, project: 'test-project', location: 'global' },
    'test-model',
  ],
] as const)(
  'configures the SDK, passes tools, and returns the complete model turn',
  async (env, options, model) => {
    const client = createGeminiClient(readConfig(env));
    const reply = {
      role: 'model',
      parts: [
        { thoughtSignature: 'signature', functionCall: { name: 'get_priorities', args: {} } },
      ],
    };
    generateContent.mockResolvedValue({ candidates: [{ content: reply }] });
    const history = [{ role: 'user', parts: [{ text: '{}' }] }];
    const signal = new AbortController().signal;
    expect(client.available).toBe(true);
    expect(await client.generate(history, coordinatorTools, systemPrompt, signal)).toEqual(reply);
    expect(init).toHaveBeenCalledWith({ ...options, httpOptions: { timeout: 8000 } });
    expect(generateContent).toHaveBeenCalledWith({
      model,
      contents: history,
      config: {
        systemInstruction: systemPrompt,
        tools: [{ functionDeclarations: coordinatorTools }],
        toolConfig: { functionCallingConfig: { mode: 'AUTO' } },
        abortSignal: signal,
      },
    });
    generateContent.mockResolvedValue({ candidates: [] });
    await expect(
      client.generate(history, coordinatorTools, systemPrompt, signal),
    ).rejects.toThrow();
  },
);
it('leaves the SDK uninitialized without credentials or a Vertex project', () => {
  for (const env of [{}, { GOOGLE_GENAI_USE_VERTEXAI: 'true' }])
    expect(createGeminiClient(readConfig(env)).available).toBe(false);
  expect(init).not.toHaveBeenCalled();
});
