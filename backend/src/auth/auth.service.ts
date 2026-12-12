import { ConflictException, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { InjectRepository } from '@nestjs/typeorm';
import * as bcrypt from 'bcryptjs';
import { Repository } from 'typeorm';
import { User } from '../users/user.entity';
import { Profile } from '../profile/profile.entity';

@Injectable()
export class AuthService {
  constructor(
    @InjectRepository(User) private users: Repository<User>,
    @InjectRepository(Profile) private profiles: Repository<Profile>,
    private jwt: JwtService,
  ) {}

  async register(email: string, password: string) {
    const normalized = email.trim().toLowerCase();
    if (await this.users.findOne({ where: { email: normalized } })) {
      throw new ConflictException('Email already registered');
    }
    const passwordHash = await bcrypt.hash(password, 10);
    const user = await this.users.save(this.users.create({ email: normalized, passwordHash }));
    await this.profiles.save(this.profiles.create({ userId: user.id, data: {} }));
    return this.token(user);
  }

  async login(email: string, password: string) {
    const user = await this.users.findOne({ where: { email: email.trim().toLowerCase() } });
    // Same error for "no such user" and "wrong password" so emails can't be probed.
    if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
      throw new UnauthorizedException('Invalid email or password');
    }
    return this.token(user);
  }

  private async token(user: User) {
    return { accessToken: await this.jwt.signAsync({ sub: user.id, email: user.email }) };
  }
}
