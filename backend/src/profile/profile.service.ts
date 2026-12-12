import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Profile } from './profile.entity';

const MAX_KEYS = 100;
const MAX_VALUE_LENGTH = 5000;

@Injectable()
export class ProfileService {
  constructor(@InjectRepository(Profile) private profiles: Repository<Profile>) {}

  async get(userId: string) {
    const row = await this.profiles.findOne({ where: { userId } });
    return row?.data ?? {};
  }

  async save(userId: string, data: unknown) {
    if (!data || typeof data !== 'object' || Array.isArray(data)) {
      throw new BadRequestException('Profile must be a JSON object');
    }
    const entries = Object.entries(data as Record<string, unknown>);
    if (entries.length > MAX_KEYS) throw new BadRequestException(`At most ${MAX_KEYS} fields`);
    const clean: Record<string, string> = {};
    for (const [key, value] of entries) {
      if (typeof value !== 'string') {
        throw new BadRequestException(`Field "${key}" must be a string`);
      }
      if (key.length > 64 || value.length > MAX_VALUE_LENGTH) {
        throw new BadRequestException(`Field "${key}" is too long`);
      }
      clean[key] = value;
    }
    await this.profiles.save({ userId, data: clean });
    return clean;
  }
}
