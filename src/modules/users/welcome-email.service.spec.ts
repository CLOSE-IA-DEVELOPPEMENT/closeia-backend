import { Test, TestingModule } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { MailerService } from '@nestjs-modules/mailer';
import { WelcomeEmailService } from './welcome-email.service';

describe('WelcomeEmailService', () => {
  let service: WelcomeEmailService;
  let sendMail: jest.Mock;

  beforeEach(async () => {
    sendMail = jest.fn().mockResolvedValue(undefined);
    const settings: Record<string, string> = {
      SMTP_HOST: 'smtp.example.com',
      SMTP_USER: 'sender@example.com',
      SMTP_PASSWORD: 'smtp-secret',
      SMTP_FROM: 'CloseIA <sender@example.com>',
      FRONTEND_URL: 'https://web.closeia.example',
      MOBILE_APP_URL:
        'https://play.google.com/store/apps/details?id=com.closeia.mobile',
    };
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        WelcomeEmailService,
        { provide: MailerService, useValue: { sendMail } },
        {
          provide: ConfigService,
          useValue: { get: (key: string) => settings[key] },
        },
      ],
    }).compile();

    service = module.get<WelcomeEmailService>(WelcomeEmailService);
  });

  type Message = { to: string; subject: string; text: string; html: string };
  const sent = () => sendMail.mock.calls[0][0] as Message;
  const student = {
    email: 'student@school.example',
    firstName: 'Aïcha',
    lastName: 'Diallo',
    roleCode: 'STUDENT',
    roleName: 'Étudiant',
    schoolName: 'Lycée des Horizons',
  };
  const playStore = (ok: boolean) =>
    jest.spyOn(globalThis, 'fetch').mockResolvedValue({ ok } as Response);

  afterEach(() => jest.restoreAllMocks());

  it('explains to members how to sign in, without linking to the admin portal', async () => {
    playStore(true);
    await service.sendWelcome(student);

    const { subject, text, html } = sent();
    expect(subject).toBe('Votre accès à CloseIA — Lycée des Horizons');
    for (const body of [text, html]) {
      expect(body).toContain('Bonjour M./Mme Aïcha Diallo,');
      expect(body).toContain('student@school.example');
      expect(body).toContain('Se connecter avec Google');
      expect(body).toContain('https://play.google.com/store/apps/details');
      expect(body).not.toContain('https://web.closeia.example/login');
    }
  });

  it('does not link to the Play Store before the application is published', async () => {
    playStore(false);
    await service.sendWelcome(student);

    expect(sent().text).toContain('elle arrive bientôt sur le Play Store');
    expect(sent().text).not.toContain('https://play.google.com');
    expect(sent().html).not.toContain('https://play.google.com');
  });

  it('gives administrators their initial password and the portal address', async () => {
    await service.sendWelcome({
      ...student,
      email: 'admin@school.example',
      roleCode: 'SCHOOL_ADMIN',
      roleName: 'Administrateur école',
      password: 'Initial-Admin-2026',
    });

    const { subject, text, html } = sent();
    expect(subject).not.toContain('Initial-Admin-2026');
    for (const body of [text, html]) {
      expect(body).toContain('admin@school.example');
      expect(body).toContain('Initial-Admin-2026');
      expect(body).toContain('https://web.closeia.example/login');
      expect(body).toContain('Changez ce mot de passe');
    }
  });

  it('never mentions an initial password to other members', async () => {
    playStore(false);
    await service.sendWelcome(student);
    expect(sent().text).not.toContain('Mot de passe initial');
  });

  it('escapes user-provided content in HTML', async () => {
    playStore(false);
    await service.sendWelcome({
      ...student,
      firstName: '<script>alert(1)</script>',
      schoolName: 'École & Collège',
    });

    expect(sent().html).not.toContain('<script>');
    expect(sent().html).toContain('&lt;script&gt;');
    expect(sent().html).toContain('École &amp; Collège');
  });

  it('sends a one-use reset link for accounts with a local password', async () => {
    const resetUrl = 'https://web.closeia.example/reset-password#token=secret-token';
    await service.sendPasswordReset({
      email: 'admin@school.example',
      firstName: 'Nadia',
      lastName: 'Martin',
      resetUrl,
    });

    expect(sent().text).toContain('Bonjour M./Mme Nadia Martin,');
    expect(sent().subject).toBe('Changer votre mot de passe CloseIA');
    expect(sent().text).toContain(resetUrl);
    expect(sent().text).toContain('30 minutes');
    expect(sent().html).toContain(resetUrl);
  });

  it('directs Google-only accounts to Google account recovery', async () => {
    await service.sendPasswordReset({
      email: 'teacher@school.example',
      firstName: 'Sam',
      lastName: '',
    });

    expect(sent().subject).toContain('Accès à votre compte');
    expect(sent().text).toContain('https://accounts.google.com/signin/recovery');
    expect(sent().text).toContain('teacher@school.example');
    expect(sent().html).toContain('Récupérer mon compte Google');
  });
});
