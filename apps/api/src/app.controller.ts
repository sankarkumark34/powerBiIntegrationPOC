import { Controller, Get, Post, Body, Req, UseGuards, UnauthorizedException } from '@nestjs/common';
import { PowerBIService } from './powerbi.service';
import { UsersService } from './users/users.service';

@Controller('api')
export class AppController {
  constructor(
    private readonly powerBIService: PowerBIService,
    private readonly usersService: UsersService,
  ) {}

  @Post('auth/login')
  async login(@Body() body: any) {
    const { username, password } = body;
    const user = await this.usersService.validateUser(username, password);
    if (!user) {
      throw new UnauthorizedException('Invalid credentials');
    }
    
    // Return mock session token for successful logins
    return {
      access_token: `db-authenticated-token-${user.username}-${Date.now()}`,
      user: {
        id: user.id,
        username: user.username,
      }
    };
  }

  @Get('powerbi/embed-info')
  async getPowerBIEmbedInfo() {
    // In a real app, you would check the Authorization header here
    return this.powerBIService.getEmbedConfig();
  }
}
