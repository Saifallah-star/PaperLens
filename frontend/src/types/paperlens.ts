export type Difficulty = 'easy' | 'medium' | 'hard';

export type PassNumber = 1 | 2 | 3;

export type WorkspaceMode = 'live' | 'demo';

export type ChatMode = 'guided' | 'open';

export type ThemeMode = 'dark' | 'light';

export interface AgentHistoryTurn {
  role: 'user' | 'assistant';
  content: string;
}

export type BackendConnectionStatus =
  | 'demo'
  | 'unconfigured'
  | 'checking'
  | 'connected'
  | 'offline';

export interface Citation {
  verified: boolean;
  page: number | null;
  section: string | null;
}

export interface InferenceMetrics {
  first_pass_valid: boolean;
  post_retry_valid: boolean;
  latency_sec: number;
  tokens_per_sec: number;
  peak_vram_gb: number;
}

export interface HealthResponse {
  status: string;
  model: string;
  adapter: string;
  gpu: string;
  vram_allocated_gb: number;
  cached_papers: string[];
}

export interface PapersResponse {
  papers: string[];
}

export interface UploadResponse {
  paper_id: string;
  filename: string;
  num_chunks: number;
  sections: string[];
}

export interface ClaimWithQuote {
  claim: string;
  verbatim_quote: string;
  citation: Citation;
}

export interface FiveCsDraft {
  category: string;
  context: string;
  correctness: string;
  contributions: string;
  clarity: string;
}

export interface Pass1Output {
  prerequisites: string[];
  claims_with_quotes: ClaimWithQuote[];
  assumptions: string[];
  five_cs_draft: FiveCsDraft;
}

export interface Pass1Response {
  output: Pass1Output;
  metrics: InferenceMetrics;
}

export interface Pass2QuestionOutput {
  question: string;
  difficulty_level: Difficulty;
}

export interface Pass2QuestionResponse {
  section_matched: string;
  pages: number[];
  output: Pass2QuestionOutput;
  metrics: InferenceMetrics;
}

export interface Pass2GradeOutput {
  accuracy_score: number;
  is_distorted: boolean;
  missing_points: string[];
  verbatim_evidence: string;
  citation: Citation;
}

export interface Pass2GradeResponse {
  output: Pass2GradeOutput;
  metrics: InferenceMetrics;
}

export interface ResearchNugget {
  takeaway: string;
  verbatim_quote: string;
  citation: Citation;
}

export interface Pass3Output {
  research_nuggets: ResearchNugget[];
  open_questions: string[];
  linked_concepts: string[];
  counter_perspectives: string[];
}

export interface Pass3Response {
  output: Pass3Output;
  metrics: InferenceMetrics;
}

export interface ConnectionLogEntry {
  id: string;
  timestamp: string;
  method: 'GET' | 'POST';
  endpoint: string;
  status: number | null;
  latencyMs: number;
  ok: boolean;
  detail?: string;
}

export interface CachedPaperMetadata {
  paperId: string;
  filename: string;
  numChunks: number | null;
  sections: string[];
  cachedAt: string;
}

export interface PendingQuestion {
  question: string;
  sectionQuery: string;
  sectionMatched: string;
  pages: number[];
  difficulty: Difficulty;
  messageId: string;
}

export interface PinnedNote {
  id: string;
  text: string;
  sourceMessageId?: string;
  section?: string;
  isDistorted?: boolean;
  createdAt: string;
}

interface BaseChatMessage {
  id: string;
  createdAt: string;
}

export interface UserPass1Message extends BaseChatMessage {
  kind: 'user_pass1';
  label: string;
}

export interface AssistantPass1Message extends BaseChatMessage {
  kind: 'assistant_pass1';
  output: Pass1Output;
  metrics: InferenceMetrics;
  introText?: string;
  proseText?: string;
  nextStepText?: string;
  suggestionChips?: string[];
  isHint?: boolean;
  isStreaming?: boolean;
  statusLabel?: string;
}

export interface UserPass2QuestionMessage extends BaseChatMessage {
  kind: 'user_pass2_question';
  sectionQuery: string;
  difficulty: Difficulty;
}

export interface AssistantPass2QuestionMessage extends BaseChatMessage {
  kind: 'assistant_pass2_question';
  sectionQuery: string;
  sectionMatched: string;
  pages: number[];
  output: Pass2QuestionOutput;
  metrics: InferenceMetrics;
  introText?: string;
  proseText?: string;
  nextStepText?: string;
  suggestionChips?: string[];
  isHint?: boolean;
  isStreaming?: boolean;
  statusLabel?: string;
}

export interface UserPass2AnswerMessage extends BaseChatMessage {
  kind: 'user_pass2_answer';
  question: string;
  sectionQuery: string;
  studentAnswer: string;
}

export interface AssistantPass2GradeMessage extends BaseChatMessage {
  kind: 'assistant_pass2_grade';
  question: string;
  sectionQuery: string;
  sectionMatched: string;
  studentAnswer: string;
  output: Pass2GradeOutput;
  metrics: InferenceMetrics;
  introText?: string;
  proseText?: string;
  nextStepText?: string;
  suggestionChips?: string[];
  isHint?: boolean;
  isStreaming?: boolean;
  statusLabel?: string;
}

export interface UserPass3Message extends BaseChatMessage {
  kind: 'user_pass3';
  verifiedStudentNotes: string;
}

export interface AssistantPass3Message extends BaseChatMessage {
  kind: 'assistant_pass3';
  verifiedStudentNotes: string;
  output: Pass3Output;
  metrics: InferenceMetrics;
  introText?: string;
  proseText?: string;
  nextStepText?: string;
  suggestionChips?: string[];
  isHint?: boolean;
  isStreaming?: boolean;
  statusLabel?: string;
}

export interface UserAgentMessage extends BaseChatMessage {
  kind: 'user_agent';
  text: string;
}

export interface AssistantAgentMessage extends BaseChatMessage {
  kind: 'assistant_agent';
  intent?: string;
  passType?: string;
  introText?: string;
  proseText?: string;
  nextStepText?: string;
  suggestionChips?: string[];
  isHint?: boolean;
  isStreaming?: boolean;
  statusLabel?: string;
  cardType?: 'pass1' | 'pass2_question' | 'pass2_grade' | 'pass3';
  cardPayload?: Pass1Response | Pass2QuestionResponse | Pass2GradeResponse | Pass3Response;
  errorDetail?: string;
  errorCode?: number;
}

export interface SystemNoticeMessage extends BaseChatMessage {
  kind: 'system_notice';
  text: string;
}

export type ChatMessage =
  | UserPass1Message
  | AssistantPass1Message
  | UserPass2QuestionMessage
  | AssistantPass2QuestionMessage
  | UserPass2AnswerMessage
  | AssistantPass2GradeMessage
  | UserPass3Message
  | AssistantPass3Message
  | UserAgentMessage
  | AssistantAgentMessage
  | SystemNoticeMessage;

export type AgentStage =
  | 'no_paper'
  | 'uploaded'
  | 'triaged'
  | 'reading'
  | 'awaiting_answer'
  | 'synthesized';

export interface AgentPendingQuestionPayload {
  question: string;
  section_query: string;
  difficulty: Difficulty;
}

export interface AgentSessionStatePayload {
  stage: AgentStage;
  last_section?: string | null;
  last_chunk_id?: number | null;
  last_question?: string | null;
  covered_sections: string[];
  pending_question: AgentPendingQuestionPayload | null;
  verified_notes: string[];
}

export interface AgentMessageStreamRequest {
  paper_id: string;
  message: string;
  mode?: ChatMode;
  history?: AgentHistoryTurn[];
  preferred_section?: string | null;
  preferred_difficulty?: Difficulty | null;
  session_state: AgentSessionStatePayload;
}

export interface AgentStreamMetaEvent {
  intent: string;
  pass_type: 'pass1' | 'pass2_question' | 'pass2_grade' | 'pass3' | 'coach' | 'hint' | 'invalid';
  is_hint: boolean;
}

export interface AgentStreamHandlers {
  onMeta?: (event: AgentStreamMetaEvent) => void;
  onStatus?: (event: { label: string }) => void;
  onToken?: (event: { target: 'intro' | 'prose' | 'next_step'; delta: string }) => void;
  onCard?: (event: {
    cardType: 'pass1' | 'pass2_question' | 'pass2_grade' | 'pass3';
    payload: Pass1Response | Pass2QuestionResponse | Pass2GradeResponse | Pass3Response;
  }) => void;
  onSuggestions?: (event: { chips: string[] }) => void;
  onError?: (event: { detail: string; code: number }) => void;
  onDone?: (event: { session_state: AgentSessionStatePayload }) => void;
}

export interface StudyNotebook {
  id: string;
  title: string;
  hasCustomTitle: boolean;
  createdAt: string;
  updatedAt: string;
  paperId: string | null;
  filename: string | null;
  numChunks: number | null;
  sections: string[];
  paperContextStartMessageId: string | null;
  currentPass: PassNumber;
  pendingQuestion: PendingQuestion | null;
  pinnedNotes: PinnedNote[];
  messages: ChatMessage[];
  stage?: AgentStage;
  lastSection?: string | null;
  lastChunkId?: number | null;
  lastQuestion?: string | null;
  coveredSections?: string[];
  chatMode?: ChatMode;
}

export interface SettingsStorageEnvelope {
  schemaVersion: 1;
  baseUrl: string;
  demoMode: boolean;
  autoPinAccurateAnswers: boolean;
  theme?: ThemeMode;
  recentLogs: ConnectionLogEntry[];
}

export interface WorkspaceStorageEnvelope {
  schemaVersion: 1;
  activeChatId: string;
  paperMetadataCache: Record<string, CachedPaperMetadata>;
  chats: StudyNotebook[];
}

export type InFlightOperation =
  | 'upload'
  | 'pass1'
  | 'pass2_question'
  | 'pass2_grade'
  | 'pass3'
  | 'agent_stream';

export interface InFlightState {
  requestId: number;
  chatId: string;
  operation: InFlightOperation;
  startedAt: number;
  abortController: AbortController;
  optimisticUserMessage?: ChatMessage;
}

export interface Pass2QuestionRequest {
  paper_id: string;
  section_query: string;
  difficulty: Difficulty;
}

export interface Pass2GradeRequest {
  paper_id: string;
  section_query: string;
  question: string;
  student_answer: string;
}

export interface Pass3SynthesizeRequest {
  paper_id: string;
  verified_student_notes: string;
}

export interface RequestOptions {
  signal?: AbortSignal;
}

export interface PaperLensTransport {
  getHealth(options?: RequestOptions): Promise<HealthResponse>;
  getPapers(options?: RequestOptions): Promise<PapersResponse>;
  uploadPdf(file: File, options?: RequestOptions): Promise<UploadResponse>;
  runPass1(paperId: string, options?: RequestOptions): Promise<Pass1Response>;
  runPass2Question(
    payload: Pass2QuestionRequest,
    options?: RequestOptions,
  ): Promise<Pass2QuestionResponse>;
  runPass2Grade(
    payload: Pass2GradeRequest,
    options?: RequestOptions,
  ): Promise<Pass2GradeResponse>;
  runPass3Synthesize(
    payload: Pass3SynthesizeRequest,
    options?: RequestOptions,
  ): Promise<Pass3Response>;
  streamAgentMessage(
    payload: AgentMessageStreamRequest,
    handlers: AgentStreamHandlers,
    signal?: AbortSignal,
  ): Promise<void>;
}
