import { Body, Controller, Post, Req, UseGuards } from '@nestjs/common';
import { JwtGuard } from '../auth/jwt.guard';
import { ResumeService } from './resume.service';

@Controller('resume')
@UseGuards(JwtGuard)
export class ResumeController {
  constructor(private resume: ResumeService) {}

  @Post('parse')
  parse(@Req() req: { user: { id: string } }, @Body() body: { pdfBase64?: unknown }) {
    return this.resume.parse(req.user.id, body?.pdfBase64);
  }
}
