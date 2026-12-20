import type {
  AnalysisMode,
  AnalyzerGameContext,
  FreeTextAnalysisResult,
  LlmAdapterConfig,
  PoliticalTextAnalyzer,
} from '../types';
import { localFrenchAnalyzer } from './analyzer';

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

/**
 * Optional pluggable LLM adapter for Settings (1A).
 * Runs local deterministic analysis as baseline & guaranteed fallback on offline, timeout, or invalid JSON.
 */
export class OptionalLlmAnalyzerAdapter implements PoliticalTextAnalyzer {
  private readonly config: LlmAdapterConfig;

  constructor(config: LlmAdapterConfig) {
    this.config = config;
  }

  async analyze(
    input: string,
    mode: AnalysisMode,
    context: AnalyzerGameContext,
  ): Promise<FreeTextAnalysisResult> {
    const baseline = localFrenchAnalyzer.analyze(input, mode, context);
    if (!this.config.enabled || !this.config.endpoint.trim()) {
      return baseline;
    }

    const controller = new AbortController();
    const timer = globalThis.setTimeout(
      () => controller.abort(),
      Math.max(500, Math.min(10_000, this.config.timeoutMs || 3000)),
    );

    try {
      const response = await globalThis.fetch(this.config.endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(this.config.apiKey ? { Authorization: `Bearer ${this.config.apiKey}` } : {}),
        },
        signal: controller.signal,
        body: JSON.stringify({
          model: this.config.model || 'gpt-4o-mini',
          response_format: { type: 'json_object' },
          messages: [
            {
              role: 'system',
              content:
                'Analyse cette proposition politique française et renvoie un JSON borné: { "inferredLabelFr": string, "pressHeadlineFr": string, "radicalityScore": 0..100, "compassDelta": { "economie": -100..100, "social": -100..100, "ecologie": -100..100, "europe": -100..100, "autorite": -100..100 } }.',
            },
            { role: 'user', content: input },
          ],
        }),
      });

      if (!response.ok) return baseline;
      const payload = (await response.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
      };
      const rawJson = payload?.choices?.[0]?.message?.content;
      if (!rawJson) return baseline;

      const parsed = JSON.parse(rawJson) as Partial<FreeTextAnalysisResult>;
      if (!parsed || typeof parsed !== 'object') return baseline;

      return {
        ...baseline,
        inferredLabelFr:
          typeof parsed.inferredLabelFr === 'string' && parsed.inferredLabelFr.length > 2
            ? parsed.inferredLabelFr.slice(0, 60)
            : baseline.inferredLabelFr,
        pressHeadlineFr:
          typeof parsed.pressHeadlineFr === 'string' && parsed.pressHeadlineFr.length > 5
            ? parsed.pressHeadlineFr.slice(0, 140)
            : baseline.pressHeadlineFr,
        radicalityScore:
          typeof parsed.radicalityScore === 'number'
            ? clamp(Math.round(parsed.radicalityScore), 0, 100)
            : baseline.radicalityScore,
        compassDelta: parsed.compassDelta
          ? {
              economie: clamp(Math.round(parsed.compassDelta.economie ?? baseline.compassDelta.economie), -100, 100),
              social: clamp(Math.round(parsed.compassDelta.social ?? baseline.compassDelta.social), -100, 100),
              ecologie: clamp(Math.round(parsed.compassDelta.ecologie ?? baseline.compassDelta.ecologie), -100, 100),
              europe: clamp(Math.round(parsed.compassDelta.europe ?? baseline.compassDelta.europe), -100, 100),
              autorite: clamp(Math.round(parsed.compassDelta.autorite ?? baseline.compassDelta.autorite), -100, 100),
            }
          : baseline.compassDelta,
        engineUsed: 'llm-adapter',
      };
    } catch {
      return baseline;
    } finally {
      globalThis.clearTimeout(timer);
    }
  }
}

export function createPoliticalAnalyzer(config?: LlmAdapterConfig): PoliticalTextAnalyzer {
  if (config?.enabled && config.endpoint.trim()) {
    return new OptionalLlmAnalyzerAdapter(config);
  }
  return localFrenchAnalyzer;
}
