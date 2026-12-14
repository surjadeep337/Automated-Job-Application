import { BadGatewayException, BadRequestException, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { GeminiService } from '../ai/gemini.service';
import { UsageService } from '../ai/usage.service';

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

@Injectable()
export class ResumeService {
  constructor(
    private config: ConfigService,
    private gemini: GeminiService,
    private usage: UsageService,
  ) {}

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

  async parse(userId: string, pdfBase64: unknown) {
    if (typeof pdfBase64 !== 'string' || !pdfBase64.startsWith('JVBER')) {
      throw new BadRequestException('pdfBase64 must be a base64-encoded PDF');
    }
    this.gemini.ensureConfigured();
    const limit = Number(this.config.get('RESUME_DAILY_LIMIT') ?? 20);
    this.usage.consume('resume', userId, limit, 'resume reads');

    const text = await this.gemini.generateJson([
      { text: this.buildPrompt() },
      { inline_data: { mime_type: 'application/pdf', data: pdfBase64 } },
    ]);
    return this.parseResponse(text);
  }
}
