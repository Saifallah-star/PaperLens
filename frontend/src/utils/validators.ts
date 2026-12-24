import type {
  Citation,
  ClaimWithQuote,
  Difficulty,
  FiveCsDraft,
  HealthResponse,
  InferenceMetrics,
  PapersResponse,
  Pass1Output,
  Pass1Response,
  Pass2GradeOutput,
  Pass2GradeResponse,
  Pass2QuestionOutput,
  Pass2QuestionResponse,
  Pass3Output,
  Pass3Response,
  ResearchNugget,
  UploadResponse,
} from '../types/paperlens';

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

export function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === 'string');
}

export function isNumberArray(value: unknown): value is number[] {
  return Array.isArray(value) && value.every(isFiniteNumber);
}

export function isDifficulty(value: unknown): value is Difficulty {
  return value === 'easy' || value === 'medium' || value === 'hard';
}

export function isValidCitation(value: unknown): value is Citation {
  if (!isRecord(value)) return false;
  return (
    typeof value.verified === 'boolean' &&
    (value.page === null || isFiniteNumber(value.page)) &&
    (value.section === null || typeof value.section === 'string')
  );
}

export function isValidInferenceMetrics(value: unknown): value is InferenceMetrics {
  if (!isRecord(value)) return false;
  return (
    typeof value.first_pass_valid === 'boolean' &&
    typeof value.post_retry_valid === 'boolean' &&
    isFiniteNumber(value.latency_sec) &&
    isFiniteNumber(value.tokens_per_sec) &&
    isFiniteNumber(value.peak_vram_gb)
  );
}

function isValidClaimWithQuote(value: unknown): value is ClaimWithQuote {
  if (!isRecord(value)) return false;
  return (
    typeof value.claim === 'string' &&
    typeof value.verbatim_quote === 'string' &&
    isValidCitation(value.citation)
  );
}

function isValidFiveCsDraft(value: unknown): value is FiveCsDraft {
  if (!isRecord(value)) return false;
  return (
    typeof value.category === 'string' &&
    typeof value.context === 'string' &&
    typeof value.correctness === 'string' &&
    typeof value.contributions === 'string' &&
    typeof value.clarity === 'string'
  );
}

export function isValidPass1Output(value: unknown): value is Pass1Output {
  if (!isRecord(value)) return false;
  return (
    isStringArray(value.prerequisites) &&
    Array.isArray(value.claims_with_quotes) &&
    value.claims_with_quotes.every(isValidClaimWithQuote) &&
    isStringArray(value.assumptions) &&
    isValidFiveCsDraft(value.five_cs_draft)
  );
}

export function isValidPass2QuestionOutput(value: unknown): value is Pass2QuestionOutput {
  if (!isRecord(value)) return false;
  return typeof value.question === 'string' && isDifficulty(value.difficulty_level);
}

export function isValidPass2GradeOutput(value: unknown): value is Pass2GradeOutput {
  if (!isRecord(value)) return false;
  return (
    isFiniteNumber(value.accuracy_score) &&
    typeof value.is_distorted === 'boolean' &&
    isStringArray(value.missing_points) &&
    typeof value.verbatim_evidence === 'string' &&
    isValidCitation(value.citation)
  );
}

function isValidResearchNugget(value: unknown): value is ResearchNugget {
  if (!isRecord(value)) return false;
  return (
    typeof value.takeaway === 'string' &&
    typeof value.verbatim_quote === 'string' &&
    isValidCitation(value.citation)
  );
}

export function isValidPass3Output(value: unknown): value is Pass3Output {
  if (!isRecord(value)) return false;
  return (
    Array.isArray(value.research_nuggets) &&
    value.research_nuggets.every(isValidResearchNugget) &&
    isStringArray(value.open_questions) &&
    isStringArray(value.linked_concepts) &&
    isStringArray(value.counter_perspectives)
  );
}

export function isValidHealthResponse(value: unknown): value is HealthResponse {
  if (!isRecord(value)) return false;
  return (
    typeof value.status === 'string' &&
    typeof value.model === 'string' &&
    typeof value.adapter === 'string' &&
    typeof value.gpu === 'string' &&
    isFiniteNumber(value.vram_allocated_gb) &&
    isStringArray(value.cached_papers)
  );
}

export function isValidPapersResponse(value: unknown): value is PapersResponse {
  if (!isRecord(value)) return false;
  return isStringArray(value.papers);
}

export function isValidUploadResponse(value: unknown): value is UploadResponse {
  if (!isRecord(value)) return false;
  return (
    typeof value.paper_id === 'string' &&
    typeof value.filename === 'string' &&
    isFiniteNumber(value.num_chunks) &&
    isStringArray(value.sections)
  );
}

export function isValidPass1Response(value: unknown): value is Pass1Response {
  if (!isRecord(value)) return false;
  return isValidPass1Output(value.output) && isValidInferenceMetrics(value.metrics);
}

export function isValidPass2QuestionResponse(value: unknown): value is Pass2QuestionResponse {
  if (!isRecord(value)) return false;
  return (
    typeof value.section_matched === 'string' &&
    isNumberArray(value.pages) &&
    isValidPass2QuestionOutput(value.output) &&
    isValidInferenceMetrics(value.metrics)
  );
}

export function isValidPass2GradeResponse(value: unknown): value is Pass2GradeResponse {
  if (!isRecord(value)) return false;
  return isValidPass2GradeOutput(value.output) && isValidInferenceMetrics(value.metrics);
}

export function isValidPass3Response(value: unknown): value is Pass3Response {
  if (!isRecord(value)) return false;
  return isValidPass3Output(value.output) && isValidInferenceMetrics(value.metrics);
}
