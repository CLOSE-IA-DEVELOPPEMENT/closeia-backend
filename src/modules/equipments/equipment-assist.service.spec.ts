import { NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import type { AuthenticatedUser } from '../../common/decorators/current-user.decorator';
import type { RagChatEvent, RagService } from '../../rag/rag.service';
import type { AiModelsService } from '../ai-models/ai-models.service';
import { EquipmentAssistService } from './equipment-assist.service';
import type { EquipmentsService } from './equipments.service';

const actor = { id: 'user' } as AuthenticatedUser;
const signal = new AbortController().signal;
const citation = {
  chunk_id: 7, source_id: 'manual', space_id: 'space', version: 2, page: 4, excerpt: 'Extrait',
};
const source = (sourceKey: string, status = 'AVAILABLE') => ({
  id: `id-${sourceKey}`, sourceKey, status, version: 2, spaceId: 'space',
  title: 'Notice', mimeType: 'application/pdf',
});

function setup(events: RagChatEvent[], sources = [source('manual'), source('other')]) {
  const streamChat = jest.fn(async function* (_params: Record<string, unknown>) {
    await Promise.resolve();
    yield* events;
  });
  const equipment = {
    id: 'eq', spaceId: 'space', name: 'Projecteur', sourceKeys: ['manual'],
    steps: [{ id: 's1', title: 'Allumer', instruction: 'Appuyer sur le bouton.' }],
  };
  const service = new EquipmentAssistService(
    { findReadable: jest.fn().mockResolvedValue({ equipment, sources }) } as unknown as EquipmentsService,
    { streamChat } as unknown as RagService,
    { modelForChat: jest.fn().mockResolvedValue('chosen-model') } as unknown as AiModelsService,
  );
  return { service, streamChat };
}

describe('EquipmentAssistService', () => {
  it('asks the RAG about the step, within the linked documents only', async () => {
    const { service, streamChat } = setup([
      { type: 'references', references: [citation, { ...citation, source_id: 'other' }] },
      { type: 'text', delta: 'Appuyez ' },
      { type: 'text', delta: 'ici.' },
      { type: 'done' },
    ]);
    const result = await service.assist('eq', { stepId: 's1', language: 'en' }, actor, signal);
    const params = streamChat.mock.calls[0][0];
    expect(params).toMatchObject({
      sourceIds: ['manual'], spaceIds: ['space'], language: { code: 'en' }, model: 'chosen-model',
    });
    expect(params.question).toContain('Appuyer sur le bouton.');
    expect(result).toMatchObject({ status: 'done', answer: 'Appuyez ici.' });
    expect(result.references).toHaveLength(1);
    expect(result.references[0]).toMatchObject({ id: 'manual~2~7~4', page: 4, documentId: 'id-manual' });
  });

  it('never searches the whole space when no linked document is available', async () => {
    const { service, streamChat } = setup([], [source('manual', 'PROCESSING'), source('other')]);
    await expect(
      service.assist('eq', { question: 'Comment ?' }, actor, signal),
    ).resolves.toMatchObject({ status: 'insufficient', references: [] });
    expect(streamChat).not.toHaveBeenCalled();
  });

  it('says when the documents do not answer', async () => {
    const { service } = setup([{ type: 'insufficient' }, { type: 'done' }]);
    const result = await service.assist('eq', { question: 'Prix ?' }, actor, signal);
    expect(result.status).toBe('insufficient');
    expect(result.answer).toBeTruthy();
  });

  it('refuses an unknown step', async () => {
    const { service } = setup([]);
    await expect(service.assist('eq', { stepId: 'x' }, actor, signal)).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it('does not return a truncated answer', async () => {
    const { service } = setup([{ type: 'text', delta: 'Appuy' }]);
    await expect(
      service.assist('eq', { question: 'Comment ?' }, actor, signal),
    ).rejects.toBeInstanceOf(ServiceUnavailableException);
  });
});
