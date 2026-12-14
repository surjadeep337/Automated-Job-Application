import { Body, Controller, Post, Req, UseGuards } from '@nestjs/common';
import { JwtGuard } from '../auth/jwt.guard';
import { FieldsService } from './fields.service';

@Controller('fields')
@UseGuards(JwtGuard)
export class FieldsController {
  constructor(private fields: FieldsService) {}

  @Post('answer')
  answer(
    @Req() req: { user: { id: string } },
    @Body() body: { profile?: unknown; questions?: unknown },
  ) {
    return this.fields.answer(req.user.id, body);
  }
}
