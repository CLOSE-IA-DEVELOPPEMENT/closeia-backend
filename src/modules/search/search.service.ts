import { Injectable } from '@nestjs/common';
import type { AuthenticatedUser } from '../../common/decorators/current-user.decorator';
import { RagService } from '../../rag/rag.service';
import type { DocumentSource } from '../spaces/entities/document-source.entity';
import { SpacesService } from '../spaces/spaces.service';
import type { SearchQueryDto } from './dto/search-query.dto';

export type SearchItem = {
  id: string;
  documentId: string;
  spaceId: string;
  spaceName: string | null;
  documentName: string;
  version: string;
  kind: 'pdf' | 'image';
  page: number | null;
  excerpt: string;
};

const EXCERPT_LENGTH = 280;

// Retire les accents et les majuscules sans changer la longueur du texte.
function fold(text: string): string {
  let out = '';
  for (const char of text) {
    const base = char.normalize('NFD')[0] ?? char;
    const lower = base.toLowerCase();
    out += lower.length === 1 ? lower : char;
  }
  return out;
}

// Extrait court centré sur le premier mot trouvé (le passage complet peut faire plusieurs paragraphes).
export function makeExcerpt(text: string, query: string): string {
  const flat = text.replace(/\s+/g, ' ').trim();
  if (flat.length <= EXCERPT_LENGTH) return flat;
  const folded = fold(flat);
  const terms = fold(query)
    .split(/\s+/)
    .filter((term) => term.length >= 2);
  let position = -1;
  for (const term of terms) {
    const found = folded.indexOf(term);
    if (found >= 0 && (position < 0 || found < position)) position = found;
  }
  if (position < 0) return `${flat.slice(0, EXCERPT_LENGTH).trimEnd()}…`;
  const start = Math.max(0, position - 80);
  const end = Math.min(flat.length, start + EXCERPT_LENGTH);
  return `${start > 0 ? '…' : ''}${flat.slice(start, end).trim()}${end < flat.length ? '…' : ''}`;
}

@Injectable()
export class SearchService {
  constructor(
    private readonly spaces: SpacesService,
    private readonly rag: RagService,
  ) {}

  // Recherche dans les documents que CET utilisateur a le droit de lire (mêmes règles que le chat) :
  // 1. passages trouvés par le moteur du RAG ; 2. documents dont le nom correspond.
  async search(query: SearchQueryDto, actor: AuthenticatedUser) {
    const term = query.q.trim();
    const limit = query.limit ?? 20;

    const accessible = await this.spaces.readableChatSources(
      query.spaceId ?? null,
      actor,
    );
    const spaceNames = new Map(
      accessible.map(({ space }) => [space.id, space.name]),
    );
    const sources = accessible.flatMap(({ sources: list }) => list);
    if (sources.length === 0) return { items: [] as SearchItem[], nextCursor: null };

    // Un passage est rattaché à (source, version) : on retrouve la ligne de la version courante.
    const byVersion = new Map<string, DocumentSource>(
      sources.map((source) => [`${source.sourceKey}:${source.version}`, source]),
    );

    const hits = await this.rag.search({
      query: term,
      spaceIds: [...spaceNames.keys()],
      sourceIds: [...new Set(sources.map((source) => source.sourceKey))],
      limit,
    });

    const items: SearchItem[] = [];
    const seen = new Set<string>();
    for (const hit of hits) {
      const source = byVersion.get(`${hit.source_id}:${hit.version}`);
      if (!source) continue; // version ancienne ou source retirée : on ne l'affiche pas
      const page =
        typeof hit.page === 'number' && hit.page >= 1 ? Math.floor(hit.page) : null;
      const id = `${hit.source_id}~${hit.version}~${hit.chunk_id}~${page ?? 0}`;
      if (seen.has(id)) continue;
      seen.add(id);
      items.push(this.toItem(id, source, spaceNames, page, makeExcerpt(hit.text, term)));
    }

    // Documents dont le nom contient le texte cherché, s'ils n'ont pas déjà un passage.
    const foldedTerm = fold(term);
    const documentsWithPassage = new Set(items.map((item) => item.documentId));
    for (const source of sources) {
      if (items.length >= limit + 5) break;
      if (documentsWithPassage.has(source.id)) continue;
      if (!fold(`${source.title} ${source.originalName}`).includes(foldedTerm)) continue;
      items.push(this.toItem(`doc~${source.id}`, source, spaceNames, null, ''));
    }

    return { items, nextCursor: null };
  }

  private toItem(
    id: string,
    source: DocumentSource,
    spaceNames: Map<string, string>,
    page: number | null,
    excerpt: string,
  ): SearchItem {
    return {
      id,
      documentId: source.id,
      spaceId: source.spaceId,
      spaceName: spaceNames.get(source.spaceId) ?? null,
      documentName: source.title,
      version: String(source.version),
      kind: source.mimeType.startsWith('image/') ? 'image' : 'pdf',
      page,
      excerpt,
    };
  }
}
