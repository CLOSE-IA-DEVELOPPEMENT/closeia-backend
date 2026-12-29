import {
  Body,
  Controller,
  Get,
  HttpCode,
  type INestApplication,
  Param,
  Patch,
  Post,
  UnauthorizedException,
} from '@nestjs/common';
import { APP_INTERCEPTOR } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import type { NextFunction, Request, Response } from 'express';
import request from 'supertest';
import type { App } from 'supertest/types';
import { AuditInterceptor } from './audit.interceptor';
import { AuditService } from './audit.service';

@Controller()
class FakeController {
  @Get('users')
  list() {
    return [];
  }

  @Post('users')
  create() {
    return { id: 'new-user', email: 'awa@example.test' };
  }

  @Patch('users/:id')
  update(@Param('id') id: string) {
    return { id };
  }

  @Post('auth/login')
  @HttpCode(200)
  login(@Body() body: { password: string }) {
    if (body.password !== 'correct-password') throw new UnauthorizedException();
    return {
      accessToken: 'secret-token',
      user: { id: 'user-1', email: 'admin@example.test', schoolId: 'school-1' },
    };
  }
}

describe('AuditInterceptor', () => {
  let app: INestApplication<App>;
  const record = jest.fn().mockResolvedValue(undefined);

  beforeEach(async () => {
    record.mockClear();
    const module = await Test.createTestingModule({
      controllers: [FakeController],
      providers: [
        { provide: AuditService, useValue: { record } },
        { provide: APP_INTERCEPTOR, useClass: AuditInterceptor },
      ],
    }).compile();
    app = module.createNestApplication();
    // Même préfixe que main.ts : les clés du catalogue en dépendent.
    app.setGlobalPrefix('api');
    app.use((req: Request & { user?: unknown }, _res: Response, next: NextFunction) => {
      if (req.headers['x-user']) {
        req.user = { id: 'actor-1', email: 'admin@example.test', schoolId: 'school-1' };
      }
      next();
    });
    await app.init();
  });

  afterEach(() => app.close());

  it('ignores routes outside the catalog', async () => {
    await request(app.getHttpServer()).get('/api/users').expect(200);
    expect(record).not.toHaveBeenCalled();
  });

  it('records a creation with its actor and resource', async () => {
    await request(app.getHttpServer())
      .post('/api/users')
      .set('x-user', '1')
      .send({ firstName: 'Awa' })
      .expect(201);
    expect(record).toHaveBeenCalledWith(
      expect.objectContaining({
        actorId: 'actor-1',
        schoolId: 'school-1',
        action: 'users.create',
        resourceId: 'new-user',
        resourceLabel: 'awa@example.test',
        outcome: 'SUCCESS',
        statusCode: 201,
        fields: ['firstName'],
      }),
    );
  });

  it('records the names of changed fields but never their values', async () => {
    await request(app.getHttpServer())
      .patch('/api/users/user-9')
      .set('x-user', '1')
      .send({ lastName: 'valeur-privee' })
      .expect(200);
    expect(record.mock.calls[0][0]).toMatchObject({
      action: 'users.update',
      resourceId: 'user-9',
      fields: ['lastName'],
    });
    expect(JSON.stringify(record.mock.calls)).not.toContain('valeur-privee');
  });

  it('identifies the user of a successful login without storing the token', async () => {
    await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email: 'admin@example.test', password: 'correct-password' })
      .expect(200);
    expect(record.mock.calls[0][0]).toMatchObject({
      actorId: 'user-1',
      schoolId: 'school-1',
      action: 'auth.login',
      outcome: 'SUCCESS',
    });
    expect(JSON.stringify(record.mock.calls)).not.toMatch(/secret-token|correct-password/);
  });

  it('records a refused login with the attempted address only', async () => {
    await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email: ' Admin@Example.test ', password: 'wrong-password' })
      .expect(401);
    expect(record.mock.calls[0][0]).toMatchObject({
      actorId: null,
      actorEmail: 'admin@example.test',
      outcome: 'FAILURE',
      statusCode: 401,
    });
    expect(JSON.stringify(record.mock.calls)).not.toContain('wrong-password');
  });
});
