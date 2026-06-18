import { Injectable, OnModuleInit, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { User } from './user.entity';
import * as bcrypt from 'bcryptjs';

@Injectable()
export class UsersService implements OnModuleInit {
  private readonly logger = new Logger(UsersService.name);

  constructor(
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
  ) {}

  async onModuleInit() {
    // Seed admin user on startup if users database is empty
    try {
      const count = await this.userRepository.count();
      if (count === 0) {
        this.logger.log('Database table "users" is empty. Seeding default test user...');
        const hashedPassword = await bcrypt.hash('password123', 10);
        const adminUser = this.userRepository.create({
          username: 'admin',
          password: hashedPassword,
        });
        await this.userRepository.save(adminUser);
        this.logger.log('Default test user created successfully! Username: admin, Password: password123');
      }
    } catch (error) {
      this.logger.error('Failed to seed default test user:', error);
    }
  }

  async findByUsername(username: string): Promise<User | null> {
    return this.userRepository.findOne({ where: { username } });
  }

  async validateUser(username: string, pass: string): Promise<any> {
    const user = await this.findByUsername(username);
    if (user) {
      const isMatch = await bcrypt.compare(pass, user.password);
      if (isMatch) {
        const { password, ...result } = user;
        return result;
      }
    }
    return null;
  }
}
