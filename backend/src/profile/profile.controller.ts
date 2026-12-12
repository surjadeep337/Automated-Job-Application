import { Body, Controller, Get, Put, Req, UseGuards } from '@nestjs/common';
import { JwtGuard } from '../auth/jwt.guard';
import { ProfileService } from './profile.service';

@Controller('profile')
@UseGuards(JwtGuard)
export class ProfileController {
  constructor(private profile: ProfileService) {}

  @Get()
  get(@Req() req: { user: { id: string } }) {
    return this.profile.get(req.user.id);
  }

  @Put()
  save(@Req() req: { user: { id: string } }, @Body() body: unknown) {
    return this.profile.save(req.user.id, body);
  }
}
