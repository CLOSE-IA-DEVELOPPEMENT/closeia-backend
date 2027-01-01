import { ConflictException, ForbiddenException } from '@nestjs/common';
import type { Repository } from 'typeorm';
import type { AuthenticatedUser } from '../../common/decorators/current-user.decorator';
import type { ConversationMessage } from '../conversations/entities/conversation-message.entity';
import { DEFAULT_AI_MODEL } from './ai-models.catalog';
import { AiModelsService } from './ai-models.service';
import type { AiModelSetting } from './entities/ai-model-setting.entity';

describe('AiModelsService', () => {
  const admin = { id: 'admin', roles: ['PLATFORM_ADMIN'] } as AuthenticatedUser;
  const other = 'gemini-3.8-flash';

  function setup(answers = 0, errors = 0, currentId: string | null = null) {
    const settings = {
      findOneBy: jest
        .fn()
        .mockResolvedValue(currentId && { modelId: currentId, changedAt: new Date() }),
      save: jest.fn(),
    };
    const query: Record<string, jest.Mock> = {};
    for (const name of ['select', 'addSelect', 'where', 'andWhere', 'groupBy'])
      query[name] = jest.fn(() => query);
    query.getRawMany = jest.fn().mockResolvedValue([
      { model: currentId ?? DEFAULT_AI_MODEL, answers: `${answers}`, errors: `${errors}` },
    ]);
    const service = new AiModelsService(
      settings as unknown as Repository<AiModelSetting>,
      { createQueryBuilder: () => query } as unknown as Repository<ConversationMessage>,
    );
    return { service, settings };
  }

  it.each([
    ['taux dépassé', 60, 6, true],
    ['taux juste à la limite', 100, 5, false],
    ['trop peu d’erreurs', 50, 4, false],
    ['trop peu de réponses', 49, 10, false],
  ])('critère : %s', async (_label, answers, errors, expected) => {
    const { service } = setup(answers, errors);
    expect((await service.overview(admin)).changeRecommended).toBe(expected);
  });

  it('refuse de changer tant que le critère n’est pas atteint', async () => {
    const { service, settings } = setup(60, 0);
    await expect(service.change(other, admin)).rejects.toBeInstanceOf(ConflictException);
    expect(settings.save).not.toHaveBeenCalled();
  });

  it('change de modèle quand le critère est atteint', async () => {
    const { service, settings } = setup(60, 6);
    await service.change(other, admin);
    expect(settings.save).toHaveBeenCalledWith(
      expect.objectContaining({ id: 1, modelId: other, changedBy: 'admin' }),
    );
  });

  it('permet toujours de revenir au modèle par défaut', async () => {
    const { service, settings } = setup(0, 0, other);
    await service.change(DEFAULT_AI_MODEL, admin);
    expect(settings.save).toHaveBeenCalled();
  });

  it('réserve la page à l’administrateur plateforme', async () => {
    const { service } = setup();
    await expect(
      service.overview({ id: 'x', roles: ['SCHOOL_ADMIN'] } as AuthenticatedUser),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('ne bloque jamais le chat', async () => {
    const { service, settings } = setup(0, 0, other);
    await expect(service.modelForChat()).resolves.toBe(other);
    settings.findOneBy.mockRejectedValue(new Error('base indisponible'));
    await expect(service.modelForChat()).resolves.toBeUndefined();
  });
});
