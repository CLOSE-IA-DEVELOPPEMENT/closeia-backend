import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, Repository } from 'typeorm';
import { Notification, NotificationCategory, NotificationKind } from './entities/notification.entity';
import { PushToken } from './entities/push-token.entity';

const MAX_NOTIFICATIONS = 50;

@Injectable()
export class NotificationsService {
  private readonly logger = new Logger(NotificationsService.name);

  constructor(
    @InjectRepository(Notification)
    private readonly notifications: Repository<Notification>,
    @InjectRepository(PushToken)
    private readonly pushTokens: Repository<PushToken>,
  ) {}

  // Enregistre (ou rattache à cet utilisateur) le jeton push d'un téléphone.
  async registerPushToken(userId: string, token: string, platform: string = 'android'): Promise<void> {
    await this.pushTokens.upsert({ userId, token, platform }, ['token']);
  }

  async removePushToken(userId: string, token: string): Promise<void> {
    await this.pushTokens.delete({ userId, token });
  }

  // Envoi via le service gratuit d'Expo. Jamais bloquant : un échec est seulement journalisé.
  async push(userId: string, title: string, body: string, data: Record<string, unknown> = {}): Promise<void> {
    try {
      const tokens = await this.pushTokens.find({ where: { userId } });
      if (!tokens.length) return;
      const response = await fetch('https://exp.host/--/api/v2/push/send', {
        method: 'POST',
        headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
        body: JSON.stringify(
          tokens.map((item) => ({
            to: item.token,
            title,
            body,
            data,
            sound: 'default',
            channelId: 'default',
            priority: 'high',
          })),
        ),
        signal: AbortSignal.timeout(10_000),
      });
      if (!response.ok) {
        this.logger.warn(`Envoi push refusé (${response.status}).`);
        return;
      }
      const result = (await response.json()) as { data?: { status: string; details?: { error?: string } }[] };
      // Un téléphone désinstallé renvoie DeviceNotRegistered : on oublie son jeton.
      const dead = (result.data ?? [])
        .map((ticket, index) => (ticket.details?.error === 'DeviceNotRegistered' ? tokens[index]?.token : null))
        .filter((token): token is string => Boolean(token));
      for (const token of dead) await this.pushTokens.delete({ token });
    } catch (error) {
      this.logger.warn(`Envoi push impossible : ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  async listForUser(userId: string) {
    const [items, unreadCount] = await Promise.all([
      this.notifications.find({
        where: { userId },
        order: { createdAt: 'DESC' },
        take: MAX_NOTIFICATIONS,
      }),
      this.notifications.count({ where: { userId, read: false } }),
    ]);

    return {
      data: items.map((item) => this.toView(item)),
      unreadCount,
    };
  }

  async createForUser(
    userId: string,
    input: {
      kind: NotificationKind;
      title: string;
      message: string;
      category?: NotificationCategory;
      // true : envoie aussi une notification sur le téléphone (jamais dans une transaction).
      push?: boolean;
    },
    manager?: EntityManager,
  ): Promise<Notification> {
    const repository = manager
      ? manager.getRepository(Notification)
      : this.notifications;
    const saved = await repository.save(
      repository.create({
        userId,
        kind: input.kind,
        title: input.title,
        message: input.message,
        category: input.category ?? 'general',
      }),
    );
    if (input.push && !manager) void this.push(userId, input.title, input.message, { notificationId: saved.id, category: saved.category });
    return saved;
  }

  async markRead(userId: string, notificationId: string): Promise<void> {
    const notification = await this.notifications.findOneBy({
      id: notificationId,
      userId,
    });
    if (!notification) {
      throw new NotFoundException('Notification introuvable.');
    }
    if (!notification.read) {
      await this.notifications.update(
        { id: notificationId, userId },
        { read: true },
      );
    }
  }

  async markAllRead(userId: string): Promise<void> {
    await this.notifications.update({ userId, read: false }, { read: true });
  }

  async clearForUser(userId: string): Promise<void> {
    await this.notifications.delete({ userId });
  }

  private toView(notification: Notification) {
    return {
      id: notification.id,
      kind: notification.kind,
      title: notification.title,
      message: notification.message,
      category: notification.category,
      createdAt: notification.createdAt,
      read: notification.read,
    };
  }
}
