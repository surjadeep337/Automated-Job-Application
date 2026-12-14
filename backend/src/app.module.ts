import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from './auth/auth.module';
import { ProfileModule } from './profile/profile.module';
import { ResumeModule } from './resume/resume.module';
import { FieldsModule } from './fields/fields.module';
import { AiModule } from './ai/ai.module';
import { User } from './users/user.entity';
import { Profile } from './profile/profile.entity';
import { HealthController } from './health.controller';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => {
        const url = config.getOrThrow<string>('DATABASE_URL');
        const local = /localhost|127\.0\.0\.1/.test(url);
        return {
          type: 'postgres' as const,
          url,
          ssl: local ? false : true,
          entities: [User, Profile],
          // Dev only: creates/updates tables automatically. Use migrations in production.
          synchronize: true,
        };
      },
    }),
    AuthModule,
    ProfileModule,
    AiModule,
    ResumeModule,
    FieldsModule,
  ],
  controllers: [HealthController],
})
export class AppModule {}
