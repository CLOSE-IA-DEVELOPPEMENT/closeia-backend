import { ServiceUnavailableException } from '@nestjs/common';
import type { AuthenticatedUser } from '../../common/decorators/current-user.decorator';
import type { RagService } from '../../rag/rag.service';
import type { DocumentSource } from '../spaces/entities/document-source.entity';
import type { SpacesService } from '../spaces/spaces.service';
import { SearchService, makeExcerpt } from './search.service';

describe('SearchService', () => {
  const actor = { id: 'u1', roles: ['STUDENT'], permissions: ['spaces.read'] } as unknown as AuthenticatedUser;
  const spaceId = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee';
  const rules = {
    id: 'row-1',
    sourceKey: 'key-1',
    version: 2,
    spaceId,
    title: 'Reglement_interieur_2026.pdf',
    originalName: 'Reglement_interieur_2026.pdf',
    mimeType: 'application/pdf',
  } as DocumentSource;
  const charter = {
    id: 'row-2',
    sourceKey: 'key-2',
    version: 1,
    spaceId,
    title: 'Charte vie scolaire',
    originalName: 'charte.pdf',
    mimeType: 'application/pdf',
  } as DocumentSource;

  function setup(hits: unknown[] | Error) {
    const spaces = {
      readableChatSources: jest.fn().mockResolvedValue([
        { space: { id: spaceId, name: 'Règlement intérieur' }, sources: [rules, charter] },
      ]),
    };
    const rag = {
      search: jest.fn(async () => {
        if (hits instanceof Error) throw hits;
        return hits;
      }),
    };
    const service = new SearchService(spaces as unknown as SpacesService, rag as unknown as RagService);
    return { service, spaces, rag };
  }

  it('returns passages with document, space, page and a short excerpt', async () => {
    const { service, rag } = setup([
      { chunk_id: 12, source_id: 'key-1', space_id: spaceId, version: 2, title: null, page: 12, text: "Conformément à l'article 12, toute absence doit être signalée.", score: 0.9 },
    ]);
    const result = await service.search({ q: 'article 12' }, actor);

    expect(rag.search).toHaveBeenCalledWith(
      expect.objectContaining({ query: 'article 12', spaceIds: [spaceId], sourceIds: ['key-1', 'key-2'], limit: 20 }),
    );
    expect(result.nextCursor).toBeNull();
    expect(result.items[0]).toEqual({
      id: 'key-1~2~12~12',
      documentId: 'row-1',
      spaceId,
      spaceName: 'Règlement intérieur',
      documentName: 'Reglement_interieur_2026.pdf',
      version: '2',
      kind: 'pdf',
      page: 12,
      excerpt: "Conformément à l'article 12, toute absence doit être signalée.",
    });
  });

  it('ignores passages of versions the user cannot read', async () => {
    const { service } = setup([
      { chunk_id: 1, source_id: 'key-1', space_id: spaceId, version: 1, title: null, page: 1, text: 'ancienne version', score: 1 },
      { chunk_id: 2, source_id: 'inconnue', space_id: spaceId, version: 1, title: null, page: 1, text: 'autre source', score: 1 },
    ]);
    const result = await service.search({ q: 'version' }, actor);
    expect(result.items).toEqual([]);
  });

  it('adds documents whose name matches, ignoring accents and case', async () => {
    const { service } = setup([]);
    const result = await service.search({ q: 'CHARTE vie' }, actor);
    expect(result.items).toHaveLength(1);
    expect(result.items[0]).toMatchObject({ id: 'doc~row-2', documentId: 'row-2', page: null, excerpt: '' });
  });

  it('returns nothing when the user can read no document', async () => {
    const { service, spaces, rag } = setup([]);
    spaces.readableChatSources.mockResolvedValue([{ space: { id: spaceId, name: 'X' }, sources: [] }]);
    expect(await service.search({ q: 'abc' }, actor)).toEqual({ items: [], nextCursor: null });
    expect(rag.search).not.toHaveBeenCalled();
  });

  it('passes the space filter to the access rules', async () => {
    const { service, spaces } = setup([]);
    await service.search({ q: 'abc', spaceId }, actor);
    expect(spaces.readableChatSources).toHaveBeenCalledWith(spaceId, actor);
  });

  it('lets a RAG outage reach the client as 503', async () => {
    const { service } = setup(new ServiceUnavailableException('indisponible'));
    await expect(service.search({ q: 'abc' }, actor)).rejects.toBeInstanceOf(ServiceUnavailableException);
  });

  it('centres a long passage on the first word found', () => {
    const text = `${'mot '.repeat(80)}complexité des algorithmes ${'fin '.repeat(80)}`;
    const excerpt = makeExcerpt(text, 'complexite');
    expect(excerpt.length).toBeLessThan(330);
    expect(excerpt).toContain('complexité');
    expect(excerpt.startsWith('…')).toBe(true);
  });
});
