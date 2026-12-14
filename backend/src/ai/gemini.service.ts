import { BadGatewayException, Injectable, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

// The only place that talks to Gemini. To switch AI providers, change this file.
@Injectable()
export class GeminiService {
  constructor(private config: ConfigService) {}

  ensureConfigured() {
    if (!this.config.get<string>('GEMINI_API_KEY')) {
      throw new ServiceUnavailableException('AI features are not configured on the server');
    }
  }

  /** Sends parts to Gemini and returns the raw JSON text of its answer. */
  async generateJson(parts: unknown[]): Promise<string> {
    this.ensureConfigured();
    const apiKey = this.config.get<string>('GEMINI_API_KEY') as string;
    const model = this.config.get<string>('GEMINI_MODEL') || 'gemini-2.5-flash';
    const base =
      this.config.get<string>('GEMINI_BASE_URL') ||
      'https://generativelanguage.googleapis.com/v1beta';

    let res: Response;
    try {
      res = await fetch(`${base}/models/${encodeURIComponent(model)}:generateContent`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
        body: JSON.stringify({
          contents: [{ parts }],
          generationConfig: { responseMimeType: 'application/json', temperature: 0 },
        }),
      });
    } catch {
      throw new BadGatewayException('Could not reach the AI service');
    }
    const data: any = await res.json().catch(() => ({}));
    if (!res.ok) {
      const msg = String(data?.error?.message || `status ${res.status}`).slice(0, 200);
      throw new BadGatewayException(`AI service error: ${msg}`);
    }
    const text =
      data?.candidates?.[0]?.content?.parts?.map((p: any) => p.text || '').join('') || '';
    if (!text) throw new BadGatewayException('The AI returned nothing. Try again.');
    return text;
  }
}
