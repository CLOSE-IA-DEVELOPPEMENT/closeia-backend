import { Controller, type INestApplication, Post, UploadedFile, UseInterceptors } from '@nestjs/common';
import { APP_INTERCEPTOR } from '@nestjs/core';
import { FileInterceptor } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import type { NextFunction, Request, Response } from 'express';
import request from 'supertest';
import type { App } from 'supertest/types';
import { DataSource } from 'typeorm';
import { AntivirusInterceptor } from '../../antivirus/antivirus.interceptor';
import { AntivirusService, InfectedFileException } from '../../antivirus/antivirus.service';
import { NotificationsService } from '../notifications/notifications.service';
import { DocumentSpace } from '../spaces/entities/document-space.entity';
import { User } from '../users/entities/user.entity';
import { AuditInterceptor } from './audit.interceptor';
import { AuditService } from './audit.service';
import { InfectedFileInterceptor } from './infected-file.interceptor';

@Controller()
class FakeController {
  @Post('spaces/:spaceId/sources')
  @UseInterceptors(FileInterceptor('file'), AntivirusInterceptor)
  upload(@UploadedFile() file: Express.Multer.File) {
    return { id: 'source-1', title: file.originalname };
  }
}

describe('InfectedFileInterceptor', () => {
  let app: INestApplication<App>;
  const record = jest.fn().mockResolvedValue(undefined);
  const notifyAdmins = jest.fn().mockResolvedValue(undefined);
  const assertClean = jest.fn((content: Buffer) =>
    content.toString() === 'virus'
      ? Promise.reject(new InfectedFileException())
      : Promise.resolve(),
  );

  beforeEach(async () => {
    jest.clearAllMocks();
    const rows = new Map<unknown, object>([
      [DocumentSpace, { name: 'Réseaux', schoolId: 'school-1' }],
      [User, { firstName: 'Awa', lastName: 'Ndiaye' }],
    ]);
    const module = await Test.createTestingModule({
      controllers: [FakeController],
      providers: [
        AntivirusInterceptor,
        { provide: AntivirusService, useValue: { assertClean } },
        { provide: AuditService, useValue: { record } },
        { provide: NotificationsService, useValue: { notifyAdmins } },
        {
          provide: DataSource,
          useValue: {
            getRepository: (entity: unknown) => ({
              findOneBy: () => Promise.resolve(rows.get(entity) ?? null),
            }),
          },
        },
        { provide: APP_INTERCEPTOR, useClass: AuditInterceptor },
        { provide: APP_INTERCEPTOR, useClass: InfectedFileInterceptor },
      ],
    }).compile();
    app = module.createNestApplication();
    app.use((req: Request & { user?: object }, _res: Response, next: NextFunction) => {
      req.user = { id: 'user-1', email: 'awa@example.test', schoolId: 'school-1' };
      next();
    });
    await app.init();
  });

  afterEach(() => app.close());

  const send = (content: string) =>
    request(app.getHttpServer())
      .post('/spaces/space-1/sources')
      .attach('file', Buffer.from(content), 'résumé cours.pdf');

  it('records one clear trace and alerts the administrators', async () => {
    await send('virus').expect(400);
    await new Promise((resolve) => setTimeout(resolve, 20));

    expect(record).toHaveBeenCalledTimes(1);
    expect(record).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'files.infected',
        outcome: 'FAILURE',
        resourceLabel: 'résumé cours.pdf',
        actorId: 'user-1',
        schoolId: 'school-1',
      }),
    );
    expect(notifyAdmins).toHaveBeenCalledWith('school-1', {
      kind: 'danger',
      title: 'Virus bloqué : résumé cours.pdf',
      message:
        'Importé par Awa Ndiaye, dans l’espace Réseaux. Le fichier n’a pas été enregistré.',
      link: '/audit',
    });
  });

  it('lets a clean file through without any alert', async () => {
    await send('cours').expect(201);
    expect(notifyAdmins).not.toHaveBeenCalled();
    expect(record).toHaveBeenCalledWith(expect.objectContaining({ action: 'sources.create' }));
  });
});

/** Toute nouvelle route qui reçoit un fichier doit passer par l'antivirus. */
it('scans every uploaded file', async () => {
  const { readdirSync, readFileSync } = await import('node:fs');
  const { join } = await import('node:path');
  const src = join(__dirname, '../..');
  const unprotected = readdirSync(src, { recursive: true })
    .map(String)
    .filter((file) => file.endsWith('.controller.ts'))
    .filter((file) => {
      const code = readFileSync(join(src, file), 'utf8');
      const received = code.match(/@UploadedFiles?\(/g)?.length ?? 0;
      const scanned = code.match(/, AntivirusInterceptor\)|^\s+AntivirusInterceptor,$/gm)?.length ?? 0;
      return received > scanned;
    });
  // Les documents des espaces sont analysés dans SpacesService, après le contrôle des droits.
  expect(unprotected).toEqual([expect.stringMatching(/spaces\.controller\.ts$/)]);
});
