import {
  BadGatewayException,
  BadRequestException,
  HttpException,
  HttpStatus,
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

export const PROFILE_KEYS: Record<string, string> = {
  fullName: 'Full name',
  fatherName: "Father's name, only if written in the resume",
  motherName: "Mother's name, only if written in the resume",
  email: 'Email address',
  phone: 'Phone number (digits only)',
  regNo: 'University registration number, if present',
  college: 'College / university name',
  degree: 'Degree, e.g. B.Tech',
  branch: 'Branch / specialization',
  gradYear: 'Expected graduation year (4 digits)',
  cgpa: 'Current CGPA',
  tenth: '10th percentage, with % sign',
  twelfth: '12th percentage, with % sign',
  dob: 'Date of birth',
  gender: 'Gender, only if written in the resume',
  city: 'City',
  github: 'GitHub username or URL',
  linkedin: 'LinkedIn URL',
  portfolio: 'Portfolio / website URL',
  skills: 'Technical skills as one comma-separated string',
};

interface Usage {
  day: string;
  count: number;
}

@Injectable()
export class ResumeService {
  // In-memory counter: resets when the server restarts. Fine for now; use the DB later.
  private usage = new Map<string, Usage>();

  constructor(private config: ConfigService) {}

  buildPrompt(): string {
    const lines = Object.entries(PROFILE_KEYS)
      .map(([k, d]) => `- ${k}: ${d}`)
      .join('\n');
    return (
      'Extract details from this resume into one JSON object with exactly these keys:\n' +
      lines +
      '\n\nRules: use only what is written in the resume. If a value is not present, ' +
      'use "" (empty string). Never guess or invent. All values must be strings. ' +
      'Return only the JSON object.'
    );
  }

  parseResponse(text: string): Record<string, string> {
    const clean = text
      .trim()
      .replace(/^```(?:json)?/i, '')
      .replace(/```$/, '')
      .trim();
    let obj: any;
    try {
      obj = JSON.parse(clean);
    } catch {
      throw new BadGatewayException('The AI returned something unreadable. Try again.');
    }
    const out: Record<string, string> = {};
    for (const k of Object.keys(PROFILE_KEYS)) {
      const v = obj?.[k];
      out[k] = typeof v === 'string' ? v.trim() : '';
    }
    return out;
  }

  private checkLimit(userId: string) {
    const limit = Number(this.config.get('RESUME_DAILY_LIMIT') ?? 20);
    const day = new Date().toISOString().slice(0, 10);
    const entry = this.usage.get(userId);
    const current = entry && entry.day === day ? entry : { day, count: 0 };
    if (current.count >= limit) {
      throw new HttpException(
        `Daily limit of ${limit} resume reads reached. Try again tomorrow.`,
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
    current.count++;
    this.usage.set(userId, current);
  }

  async parse(userId: string, pdfBase64: unknown) {
    if (typeof pdfBase64 !== 'string' || !pdfBase64.startsWith('JVBER')) {
      throw new BadRequestException('pdfBase64 must be a base64-encoded PDF');
    }
    const apiKey = this.config.get<string>('GEMINI_API_KEY');
    if (!apiKey) {
      throw new ServiceUnavailableException('Resume reading is not configured on the server');
    }
    this.checkLimit(userId);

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
          contents: [
            {
              parts: [
                { text: this.buildPrompt() },
                { inline_data: { mime_type: 'application/pdf', data: pdfBase64 } },
              ],
            },
          ],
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
    const text = data?.candidates?.[0]?.content?.parts?.map((p: any) => p.text || '').join('') || '';
    if (!text) throw new BadGatewayException('The AI returned nothing. Try again.');
    return this.parseResponse(text);
  }
}
