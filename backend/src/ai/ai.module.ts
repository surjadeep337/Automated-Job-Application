import { Global, Module } from '@nestjs/common';
import { GeminiService } from './gemini.service';
import { UsageService } from './usage.service';

@Global()
@Module({
  providers: [GeminiService, UsageService],
  exports: [GeminiService, UsageService],
})
export class AiModule {}
