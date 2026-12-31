import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, Repository } from 'typeorm';
import { RoleCode } from '../roles/roles.constants';
import { User, UserStatus } from '../users/entities/user.entity';
import { Notification, NotificationKind } from './entities/notification.entity';

const MAX_NOTIFICATIONS = 50;

export interface NotificationInput {
  kind: NotificationKind;
  title: string;
  message: string;
  link?: string;
}

@Injectable()
export class NotificationsService {
  private readonly logger = new Logger(NotificationsService.name);

  constructor(
    @InjectRepository(Notification)
    private readonly notifications: Repository<Notification>,
  ) {}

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
    input: NotificationInput,
    manager?: EntityManager,
  ): Promise<Notification> {
    const repository = manager
      ? manager.getRepository(Notification)
      : this.notifications;
    return repository.save(
      repository.create({
        userId,
        kind: input.kind,
        title: input.title,
        message: input.message,
        link: input.link ?? null,
      }),
    );
  }

  /**
   * Prévient les administrateurs plateforme et ceux de l'école concernée.
   * Une alerte qui échoue ne doit jamais bloquer l'action qui l'a déclenchée.
   */
  async notifyAdmins(schoolId: string | null, input: NotificationInput): Promise<void> {
    try {
      const recipients = await this.notifications.manager
        .getRepository(User)
        .createQueryBuilder('user')
        .innerJoin('user.assignments', 'assignment')
        .innerJoin('assignment.role', 'role')
        .select('DISTINCT user.id', 'id')
        .where('user.status = :status', { status: UserStatus.ACTIVE })
        .andWhere(
          '(role.code = :platform OR (role.code = :school AND assignment.schoolId = :schoolId))',
          { platform: RoleCode.PlatformAdmin, school: RoleCode.SchoolAdmin, schoolId },
        )
        .getRawMany<{ id: string }>();
      if (!recipients.length) return;
      await this.notifications.insert(
        recipients.map(({ id }) => ({
          userId: id,
          kind: input.kind,
          title: input.title.slice(0, 180),
          message: input.message,
          link: input.link ?? null,
        })),
      );
    } catch (error) {
      this.logger.error(
        `Alerte non envoyée aux administrateurs : ${input.title}`,
        error instanceof Error ? error.stack : String(error),
      );
    }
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
      link: notification.link ?? null,
      createdAt: notification.createdAt,
      read: notification.read,
    };
  }
}
