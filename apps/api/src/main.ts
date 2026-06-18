import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  
  // Enable CORS for the React UI
  app.enableCors({
    origin: 'http://localhost:5173', // Vite default port
    credentials: true,
  });

  await app.listen(process.env.PORT ?? 3000);
}
bootstrap();
