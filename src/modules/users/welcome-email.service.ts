import {
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { MailerService } from '@nestjs-modules/mailer';
import { type EmailContent, renderHtml, renderText } from './email-layout';

export interface WelcomeEmailInput {
  email: string;
  firstName: string;
  lastName: string;
  roleCode: string;
  roleName: string;
  schoolName: string;
  /** Administrateurs seulement : mot de passe choisi à la création du compte. */
  password?: string;
}

export interface AccountAccessEmailInput {
  email: string;
  firstName: string;
  lastName: string;
  resetUrl?: string;
  /** Demande faite par la personne elle-même (« Mot de passe oublié »). */
  requestedBySelf?: boolean;
}

const DEFAULT_MOBILE_APP_URL =
  'https://play.google.com/store/apps/details?id=com.hilphasteam.DevMobile';
const APP_CHECK_MS = 60 * 60 * 1000;

/** La civilité n'est pas enregistrée : « M./Mme » convient à tout le monde. */
function greetingFor(person: { firstName: string; lastName: string }): string {
  const name = `${person.firstName.trim()} ${person.lastName.trim()}`.trim();
  return name ? `Bonjour M./Mme ${name}` : 'Bonjour';
}

@Injectable()
export class WelcomeEmailService {
  private readonly logger = new Logger(WelcomeEmailService.name);
  private appCheck?: { at: number; published: Promise<boolean> };

  constructor(
    private readonly mailer: MailerService,
    private readonly config: ConfigService,
  ) {}

  async sendWelcome(input: WelcomeEmailInput): Promise<void> {
    const siteUrl = this.requireEmailConfiguration();
    const schoolName = input.schoolName.trim() || 'votre établissement';
    const common = {
      greeting: greetingFor(input),
      details: [
        { label: 'Établissement', value: schoolName },
        { label: 'Rôle', value: input.roleName.trim() },
        { label: 'Adresse de connexion', value: input.email },
      ],
    };
    const content: EmailContent = input.password
      ? {
          ...common,
          // Jamais dans l'aperçu : il s'affiche sur l'écran verrouillé du téléphone.
          preview: 'Vos identifiants pour ouvrir le portail d’administration.',
          title: 'Votre compte administrateur est prêt',
          paragraphs: [
            'Vous pouvez maintenant gérer les utilisateurs, les documents et les signalements de votre établissement depuis le portail CloseIA.',
            'Voici vos identifiants :',
          ],
          details: [
            ...common.details,
            { label: 'Mot de passe initial', value: input.password },
          ],
          button: {
            label: 'Ouvrir le portail',
            url: new URL('/login', siteUrl).toString(),
          },
          note: 'Changez ce mot de passe après votre première connexion, dans Paramètres. Ne transférez pas ce message et ne partagez pas vos identifiants.',
        }
      : { ...common, ...(await this.memberContent()) };

    await this.send(
      input.email,
      input.password
        ? 'Votre compte administrateur CloseIA'
        : `Votre accès à CloseIA — ${schoolName}`,
      content,
      siteUrl,
      'Le compte a été créé, mais le courriel de bienvenue n’a pas pu être envoyé.',
    );
  }

  async sendPasswordReset(input: AccountAccessEmailInput): Promise<void> {
    const siteUrl = this.requireEmailConfiguration();
    const greeting = greetingFor(input);
    const content: EmailContent = input.resetUrl
      ? {
          greeting,
          preview: 'Votre lien est valable pendant 30 minutes.',
          title: 'Choisissez un nouveau mot de passe',
          paragraphs: [
            input.requestedBySelf
              ? 'Vous avez demandé un lien pour changer le mot de passe de votre compte CloseIA.'
              : 'Un administrateur a demandé l’envoi d’un lien pour changer le mot de passe de votre compte CloseIA.',
          ],
          button: { label: 'Changer mon mot de passe', url: input.resetUrl },
          note: 'Ce lien est valable pendant 30 minutes et ne peut être utilisé qu’une seule fois. Si vous n’avez rien demandé, ignorez ce message : votre mot de passe actuel reste valable.',
        }
      : {
          greeting,
          preview: 'CloseIA utilise votre compte Google : voici comment retrouver votre accès.',
          title: 'Retrouver l’accès à votre compte',
          paragraphs: [
            'Votre compte CloseIA s’ouvre avec le compte Google de votre établissement. CloseIA ne connaît donc pas votre mot de passe.',
          ],
          steps: [
            'Ouvrez CloseIA et touchez « Se connecter avec Google ».',
            `Choisissez l’adresse ${input.email}.`,
            'Si Google refuse votre mot de passe, récupérez-le avec le bouton ci-dessous.',
          ],
          button: {
            label: 'Récupérer mon compte Google',
            url: 'https://accounts.google.com/signin/recovery',
          },
          note: 'Toujours bloqué ? Contactez l’administrateur de votre établissement.',
        };

    await this.send(
      input.email,
      input.resetUrl
        ? 'Changer votre mot de passe CloseIA'
        : 'Accès à votre compte CloseIA',
      content,
      siteUrl,
      'Le courriel contenant les instructions d’accès n’a pas pu être envoyé.',
    );
  }

  /** Étudiants, personnel et invités : l'application mobile seulement, le portail leur est fermé. */
  private async memberContent(): Promise<
    Omit<EmailContent, 'greeting' | 'details'>
  > {
    const published = await this.isMobileAppPublished();
    return {
      preview: 'Posez vos questions sur les documents de votre établissement.',
      title: 'Bienvenue sur CloseIA',
      paragraphs: [
        'Votre compte est ouvert. CloseIA répond à vos questions à partir des documents de votre établissement, et vous montre toujours ses sources.',
      ],
      steps: [
        published
          ? 'Installez l’application CloseIA sur votre téléphone Android.'
          : 'Installez l’application CloseIA dès que votre établissement vous l’indique : elle arrive bientôt sur le Play Store.',
        'Touchez « Se connecter avec Google ».',
        'Choisissez l’adresse de connexion indiquée ci-dessus. Aucun mot de passe CloseIA à retenir.',
      ],
      ...(published
        ? {
            button: {
              label: 'Installer l’application',
              url: this.mobileAppUrl(),
            },
          }
        : {}),
    };
  }

  private mobileAppUrl(): string {
    return this.config.get<string>('MOBILE_APP_URL') ?? DEFAULT_MOBILE_APP_URL;
  }

  /** Pas de bouton vers une page introuvable : on vérifie que l'application est en ligne (1 fois par heure). */
  private isMobileAppPublished(): Promise<boolean> {
    if (!this.appCheck || Date.now() - this.appCheck.at > APP_CHECK_MS) {
      this.appCheck = {
        at: Date.now(),
        published: fetch(this.mobileAppUrl(), {
          signal: AbortSignal.timeout(4000),
        }).then(
          (response) => response.ok,
          () => false,
        ),
      };
    }
    return this.appCheck.published;
  }

  private async send(
    to: string,
    subject: string,
    content: EmailContent,
    siteUrl: string,
    failure: string,
  ): Promise<void> {
    try {
      await this.mailer.sendMail({
        to,
        subject,
        text: renderText(content),
        html: renderHtml(content, siteUrl),
      });
    } catch (error) {
      this.logger.error(
        `Échec de l’envoi de « ${subject} » à ${to}.`,
        error instanceof Error ? error.stack : String(error),
      );
      throw new ServiceUnavailableException(failure);
    }
  }

  private requireEmailConfiguration(): string {
    const host = this.config.get<string>('SMTP_HOST');
    const username = this.config.get<string>('SMTP_USER');
    const password = this.config.get<string>('SMTP_PASSWORD');
    const from = this.config.get<string>('SMTP_FROM');
    const frontendUrl = this.config.get<string>('FRONTEND_URL');
    if (!host || !username || !password || !from || !frontendUrl) {
      throw new ServiceUnavailableException(
        'Le service e-mail n’est pas configuré. Renseignez les variables SMTP du backend.',
      );
    }
    return frontendUrl;
  }
}
