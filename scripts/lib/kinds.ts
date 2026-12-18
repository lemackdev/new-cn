/**
 * Registry of canonical entity kinds: where files live, which schema validates
 * them, and which fields reference which other kinds (referential integrity).
 *
 * ref path syntax: "a.b" nested field, "items[]" array of values,
 * "items[].x" field x of every array element.
 */
export type Layer = 'outer' | 'inner';

export interface RefRule {
  path: string;
  targets: string[];
  /** Target must belong to the same animatedSeriesId as the referencing record. */
  sameSeries?: boolean;
}

export interface KindDef {
  kind: string;
  dir: string; // under data/
  schema: string; // file in schemas/
  layer: Layer;
  /** For inner kinds: id must equal `${animatedSeriesId}-${slug}`. */
  seriesScoped?: boolean;
  refs: RefRule[];
}

const SRC: RefRule = { path: 'sources[].ref', targets: ['episode', 'animated-episode', 'source'] };
const RET: RefRule = { path: 'retconIds[]', targets: ['retcon'] };
const HIST_SRC: RefRule = { path: 'history[].sources[].ref', targets: ['episode', 'animated-episode', 'source'] };
const ASSET = (path = 'visualAssetIds[]'): RefRule => ({ path, targets: ['visual-asset'] });
const SERIES: RefRule = { path: 'animatedSeriesId', targets: ['animated-series'] };

export const KINDS: KindDef[] = [
  { kind: 'episode', dir: 'episodes', schema: 'episode', layer: 'outer', refs: [SRC, RET,
    { path: 'locationIds[]', targets: ['location'] },
    { path: 'characterIds[]', targets: ['character'] },
    { path: 'organizationIds[]', targets: ['organization'] },
    { path: 'animatedSeriesIds[]', targets: ['animated-series'] },
    { path: 'timelineEventIds[]', targets: ['timeline-event'] }] },
  { kind: 'character', dir: 'characters', schema: 'character', layer: 'outer', refs: [SRC, RET, ASSET(),
    { path: 'employmentHistory[].organizationId', targets: ['organization'] },
    { path: 'residenceHistory[].locationId', targets: ['location'] },
    { path: 'familyRelationshipIds[]', targets: ['relationship'] },
    { path: 'professionalRelationshipIds[]', targets: ['relationship'] },
    { path: 'firstAppearance.episodeId', targets: ['episode'] }] },
  { kind: 'organization', dir: 'organizations', schema: 'organization', layer: 'outer', refs: [SRC, RET, ASSET(), HIST_SRC,
    { path: 'parentOrganizationId', targets: ['organization'] },
    { path: 'locationIds[]', targets: ['location'] }] },
  { kind: 'studio', dir: 'studios', schema: 'studio', layer: 'outer', refs: [SRC, RET, ASSET(), HIST_SRC,
    { path: 'organizationId', targets: ['organization'] },
    { path: 'locationIds[]', targets: ['location'] }] },
  { kind: 'location', dir: 'locations', schema: 'location', layer: 'outer', refs: [SRC, RET, ASSET(),
    { path: 'parentLocationId', targets: ['location'] }] },
  { kind: 'relationship', dir: 'relationships', schema: 'relationship', layer: 'outer', refs: [SRC, RET,
    { path: 'participantIds[]', targets: ['character', 'organization', 'studio', 'animated-character'] },
    { path: 'states[].sources[].ref', targets: ['episode', 'animated-episode', 'source'] },
    { path: 'animatedSeriesId', targets: ['animated-series'] }] },
  { kind: 'animated-series', dir: 'animated-series', schema: 'animated-series', layer: 'inner', refs: [SRC, RET,
    { path: 'creatorIds[]', targets: ['character'] },
    { path: 'writerIds[]', targets: ['character'] },
    { path: 'studioIds[]', targets: ['studio'] },
    { path: 'mainCharacterIds[]', targets: ['animated-character'], sameSeries: true },
    { path: 'supportingCharacterIds[]', targets: ['animated-character'], sameSeries: true },
    { path: 'seasonIds[]', targets: ['season'], sameSeries: true },
    ASSET('logoAssetIds[]')] },
  { kind: 'animated-character', dir: 'animated-characters', schema: 'animated-character', layer: 'inner', seriesScoped: true, refs: [SRC, RET, SERIES,
    { path: 'voiceActorIds[]', targets: ['character'] },
    { path: 'approvedModelSheetIds[]', targets: ['visual-asset'] },
    { path: 'hairReferenceId', targets: ['visual-asset'], sameSeries: true },
    { path: 'familyRelationshipIds[]', targets: ['relationship'] },
    { path: 'relationshipIds[]', targets: ['relationship'] },
    { path: 'firstAppearance.animatedEpisodeId', targets: ['animated-episode'], sameSeries: true }] },
  { kind: 'animated-episode', dir: 'animated-episodes', schema: 'animated-episode', layer: 'inner', seriesScoped: true, refs: [SRC, RET, SERIES, ASSET(),
    { path: 'seasonId', targets: ['season'], sameSeries: true },
    { path: 'characterIds[]', targets: ['animated-character'], sameSeries: true },
    { path: 'locationIds[]', targets: ['animated-location'], sameSeries: true }] },
  { kind: 'animated-location', dir: 'animated-locations', schema: 'animated-location', layer: 'inner', seriesScoped: true, refs: [SRC, RET, SERIES, ASSET(),
    { path: 'parentLocationId', targets: ['animated-location'], sameSeries: true }] },
  { kind: 'season', dir: 'seasons', schema: 'season', layer: 'inner', seriesScoped: true, refs: [SRC, RET, SERIES,
    { path: 'productionProjectId', targets: ['production-project'], sameSeries: true },
    { path: 'episodeIds[]', targets: ['animated-episode'], sameSeries: true }] },
  { kind: 'production-project', dir: 'production-projects', schema: 'production-project', layer: 'outer', refs: [SRC, RET, SERIES,
    { path: 'milestones[].sources[].ref', targets: ['episode', 'animated-episode', 'source'] },
    { path: 'seasonId', targets: ['season'], sameSeries: true }] },
  { kind: 'credit', dir: 'credits', schema: 'credit', layer: 'outer', refs: [SRC, RET,
    { path: 'personId', targets: ['character'] },
    { path: 'subjectId', targets: ['animated-series', 'season', 'animated-episode', 'production-project', 'episode'] }] },
  { kind: 'contract', dir: 'contracts', schema: 'contract', layer: 'outer', refs: [SRC, RET,
    { path: 'partyIds[]', targets: ['character', 'organization', 'studio'] },
    { path: 'subjectIds[]', targets: ['animated-series', 'season', 'production-project'] }] },
  { kind: 'release', dir: 'releases', schema: 'release', layer: 'outer', refs: [SRC, RET, SERIES,
    { path: 'animatedEpisodeId', targets: ['animated-episode'], sameSeries: true },
    { path: 'seasonId', targets: ['season'], sameSeries: true }] },
  { kind: 'publication', dir: 'publications', schema: 'publication', layer: 'outer', refs: [SRC, RET,
    { path: 'publisherOrganizationId', targets: ['organization'] },
    { path: 'subjectIds[]', targets: ['character', 'organization', 'studio', 'animated-series', 'season', 'animated-episode', 'production-project', 'episode'] }] },
  { kind: 'audience-metric', dir: 'audience-metrics', schema: 'audience-metric', layer: 'outer', refs: [SRC, RET,
    { path: 'subjectId', targets: ['animated-series', 'season', 'animated-episode', 'episode'] }] },
  { kind: 'award', dir: 'awards', schema: 'award', layer: 'outer', refs: [SRC, RET,
    { path: 'awardingOrganizationId', targets: ['organization'] },
    { path: 'nomineeIds[]', targets: ['character', 'organization', 'studio', 'animated-series', 'season', 'animated-episode'] },
    { path: 'winnerIds[]', targets: ['character', 'organization', 'studio', 'animated-series', 'season', 'animated-episode'] }] },
  { kind: 'timeline-event', dir: 'timeline', schema: 'timeline-event', layer: 'outer', refs: [SRC, RET,
    { path: 'animatedSeriesId', targets: ['animated-series'] },
    { path: 'episodeIds[]', targets: ['episode', 'animated-episode'] },
    { path: 'after[]', targets: ['timeline-event'] },
    { path: 'before[]', targets: ['timeline-event'] }] },
  { kind: 'visual-asset', dir: 'visual-assets', schema: 'visual-asset', layer: 'outer', refs: [SRC, RET,
    { path: 'entityRefs[]', targets: ['*'] },
    { path: 'animatedSeriesId', targets: ['animated-series'] },
    { path: 'supersedes', targets: ['visual-asset'] }] },
  { kind: 'source', dir: 'sources', schema: 'source', layer: 'outer', refs: [RET] },
  { kind: 'retcon', dir: 'retcons', schema: 'retcon', layer: 'outer', refs: [SRC] },
];

export const KIND_BY_NAME = new Map(KINDS.map((k) => [k.kind, k]));

export const PRODUCTION_STAGES = [
  'concept', 'pitch', 'development', 'visual-development', 'pilot-writing', 'storyboarding',
  'voice-casting', 'animatic', 'animation-testing', 'pilot-production', 'pilot-review', 'greenlit',
  'season-production', 'post-production', 'marketing', 'released', 'renewed', 'hiatus', 'cancelled', 'completed',
] as const;
