export type AIProvider = 'openai' | 'anthropic';

export interface AIConfig {
  provider: AIProvider;
  apiKey: string;
  model?: string;
}

export async function generateAIResponse(query: string, config: AIConfig): Promise<string> {
  // If the apiKey isn't passed explicitly in the config (e.g. from an ad-hoc caller),
  // let the backend try to use the stored settings key.
  const finalApiKey = config.apiKey || '';
  
  return window.bridge.generateAIResponse({
    query,
    config: {
      provider: config.provider,
      apiKey: finalApiKey,
      model: config.model,
    },
  });
}
