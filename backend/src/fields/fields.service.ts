import { BadGatewayException, BadRequestException, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { GeminiService } from '../ai/gemini.service';
import { UsageService } from '../ai/usage.service';
import { OMIT_FROM_AI, SENSITIVE } from './sensitive';

const TYPES = ['text', 'paragraph', 'choice', 'dropdown'] as const;
type QType = (typeof TYPES)[number];

interface Question {
  id: number;
  title: string;
  type: QType;
  options: string[];
}

export interface Answer {
  id: number;
  value: string;
  source: 'profile' | 'draft';
  confidence: number;
}

const MIN_CONFIDENCE = 0.6;
const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');

@Injectable()
export class FieldsService {
  constructor(
    private config: ConfigService,
    private gemini: GeminiService,
    private usage: UsageService,
  ) {}

  private cleanProfile(input: unknown): Record<string, string> {
    if (!input || typeof input !== 'object' || Array.isArray(input)) {
      throw new BadRequestException('profile must be an object');
    }
    const entries = Object.entries(input as Record<string, unknown>);
    if (entries.length > 100) throw new BadRequestException('profile has too many fields');
    const out: Record<string, string> = {};
    for (const [k, v] of entries) {
      if (typeof v !== 'string' || k.length > 64 || v.length > 5000) {
        throw new BadRequestException(`profile field "${k}" is invalid`);
      }
      if (v.trim() && !OMIT_FROM_AI.has(k)) out[k] = v.trim();
    }
    return out;
  }

  private cleanQuestions(input: unknown): Question[] {
    if (!Array.isArray(input) || input.length === 0 || input.length > 40) {
      throw new BadRequestException('questions must be a list of 1 to 40 items');
    }
    const out: Question[] = [];
    for (const q of input) {
      const ok =
        q &&
        Number.isInteger(q.id) &&
        typeof q.title === 'string' &&
        q.title.length > 0 &&
        q.title.length <= 300 &&
        TYPES.includes(q.type);
      if (!ok) throw new BadRequestException('A question has an invalid shape');
      const options: string[] = Array.isArray(q.options) ? q.options : [];
      if (
        options.length > 30 ||
        options.some((o) => typeof o !== 'string' || o.length === 0 || o.length > 150)
      ) {
        throw new BadRequestException('A question has invalid options');
      }
      if ((q.type === 'choice' || q.type === 'dropdown') && options.length === 0) {
        throw new BadRequestException('Choice questions need options');
      }
      // Sensitive questions are dropped here, so they never reach the AI.
      if (SENSITIVE.test(q.title)) continue;
      out.push({ id: q.id, title: q.title, type: q.type, options });
    }
    return out;
  }

  buildPrompt(profile: Record<string, string>, questions: Question[]): string {
    return (
      'You help a student fill job application form questions using ONLY the profile below.\n\n' +
      'Return a JSON array with one object per question: ' +
      '{"id": number, "value": string, "source": "profile" | "draft" | "none", "confidence": number between 0 and 1}.\n\n' +
      'Rules:\n' +
      '- "profile": the answer is stated in, or directly follows from, the profile.\n' +
      '- "draft": an open-ended question (motivation, strengths, self-introduction). Write at most 3 sentences in the first person, using only facts from the profile. Never invent experience, employers, numbers, awards or achievements.\n' +
      '- "none": the profile does not contain the answer. Then value must be "".\n' +
      '- For type "choice" or "dropdown", value must be exactly one of the given options, otherwise use "none".\n' +
      '- Never answer questions about caste, religion, disability, salary, visa or work authorization, criminal record, or other sensitive personal matters: use "none".\n' +
      '- Do not guess. Return only the JSON array.\n\n' +
      'Profile (JSON):\n' +
      JSON.stringify(profile) +
      '\n\nQuestions (JSON array):\n' +
      JSON.stringify(questions)
    );
  }

  parseAnswers(text: string, questions: Question[]): Answer[] {
    const clean = text.trim().replace(/^```(?:json)?/i, '').replace(/```$/, '').trim();
    let data: any;
    try {
      data = JSON.parse(clean);
    } catch {
      throw new BadGatewayException('The AI returned something unreadable. Try again.');
    }
    const list = Array.isArray(data) ? data : data?.answers;
    if (!Array.isArray(list)) throw new BadGatewayException('The AI returned an unexpected format.');

    const byId = new Map(questions.map((q) => [q.id, q]));
    const seen = new Set<number>();
    const out: Answer[] = [];
    for (const a of list) {
      const q = byId.get(a?.id);
      if (!q || seen.has(q.id)) continue;
      if (a.source !== 'profile' && a.source !== 'draft') continue;
      if (typeof a.value !== 'string' || !a.value.trim() || a.value.length > 2000) continue;
      const confidence = Number(a.confidence);
      if (!(confidence >= MIN_CONFIDENCE)) continue;

      let value = a.value.trim();
      if (q.type === 'choice' || q.type === 'dropdown') {
        const hit = q.options.find((o) => norm(o) === norm(value));
        if (!hit) continue; // the AI invented an option: drop it
        value = hit;
      }
      seen.add(q.id);
      out.push({ id: q.id, value, source: a.source, confidence });
    }
    return out;
  }

  async answer(userId: string, body: { profile?: unknown; questions?: unknown }) {
    const profile = this.cleanProfile(body?.profile);
    const questions = this.cleanQuestions(body?.questions);
    if (questions.length === 0) return { answers: [] };

    this.gemini.ensureConfigured();
    const limit = Number(this.config.get('FIELDS_DAILY_LIMIT') ?? 60);
    this.usage.consume('fields', userId, limit, 'AI form-help requests');

    const text = await this.gemini.generateJson([{ text: this.buildPrompt(profile, questions) }]);
    return { answers: this.parseAnswers(text, questions) };
  }
}
