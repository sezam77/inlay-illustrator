/**
 * English labels of the settings pages. Korean originals (from Asset Maid) are in some trailing comments.
 * Keep every settings label in this module.
 */

/** Shared frame / save controls (`axt` header 143521, `gxt` 145470). */
export const COMMON_LABELS = {
  saveChanges: "Save setting changes", // 설정 변경 저장
  unsavedChanges: "Unsaved setting changes", // 저장되지 않은 설정 변경 있음
  saveFailed: (message: string) => `Settings save failed: ${message}`, // 설정 저장 실패: …
  saved: "Settings saved.",
  loading: "Loading settings", // (sr-only)
  loadFailed: "Could not load the settings.",
  reload: "Reload", // 다시 불러오기
  selected: "Selected", // 선택됨
  cancel: "Cancel", // 취소
  add: "Add", // 추가
  edit: "Edit", // 편집
  save: "Save", // 저장
  delete: "Delete", // 삭제
  close: "Close", // 닫기
  copy: "Copy",
  copied: "Copied", // 복사 완료
  later: "Later",
  notAvailableYet: "Not available yet in Inlay Illustrator.",
  seconds: (n: number) => `${n}s`, // N초
  times: (n: number) => `${n}×`, // N회
  defaultOption: "Default", // 기본값
  noCharacter: "Open a chat or pick a character in the rail to edit its settings.",
  connectionDefault: "Lumiverse default connection",
  connectionModel: (model: string) => (model ? `Connection model (${model})` : "Connection model"),
  existingValue: (value: string) => `${value} (existing setting)` // (기존 설정)
} as const;

/** Page titles (`C0t` 143549, `Fwe` 145639). */
export const PAGE_TITLES = {
  "image-model": "Image generation", // 이미지 생성 모델 설정
  logs: "Run logs", // 실행 로그
  "fork-streaming": "Streaming mode",
  "fork-inspector": "Prompt inspector",
  "fork-display": "Display"
} as const;

/* ---------------------------------------------------------------------------------------------- */
/* Image generation model settings (`axt` image-model panel 144098)                                */
/* ---------------------------------------------------------------------------------------------- */

export const IMAGE_LABELS = {
  connectionGroup: "Image generation model", // 이미지 생성 모델
  connection: "Image generation connection",
  connectionHint: "Images are made through a Lumiverse image generation connection. API key and URL are set in Lumiverse.",
  noConnections: "No Lumiverse image generation connections found.",
  providerKinds: {
    novelai: { label: "NovelAI", description: "Generates images with NovelAI through Lumiverse." }, // Novel Ai / NovelAI API로 이미지를 직접 생성합니다.
    "comfy-ui": { label: "ComfyUI", description: "Generates images with a ComfyUI workflow through Lumiverse." } // Comfy UI / 로컬 Comfy UI 워크플로로 이미지를 생성합니다.
  },
  promptFormat: "Prompt format",
  codecs: { "novelai-structured": "NovelAI structured prompts", "anima-flat": "Anima flat prompts" },
  model: "Model", // NovelAI 모델
  modelAria: "Image generation model",
  effort: "Effort", // Effort
  effortAria: "NovelAI V5 effort", // NovelAI V5 Effort
  effortHigh: "High", // High
  effortMedium: "Medium", // Medium
  effortMediumNote: "Medium generates with 14 steps and Euler Ancestral. CFG rescale and the global, artist and character negatives are not applied. Your settings are used again when you switch back to High.", // Medium은 14 스텝과 Euler Ancestral로 생성합니다. CFG 리스케일과 전역·작가·캐릭터 네거티브는 적용하지 않으며, High로 돌아가면 기존 설정을 다시 사용합니다.
  testConnection: "Check connection", // Comfy UI 연결 확인
  connected: (ms: number) => `Connected · ${ms}ms`, // 연결됨 · Nms
  connectionFailed: "Connection failed", // 연결 실패
  novelaiBox: "NovelAI",
  sampler: "Sampler", // 샘플러
  samplerAria: "NovelAI sampler", // NovelAI 샘플러
  noiseSchedule: "Noise schedule", // 노이즈 스케줄
  noiseScheduleAria: "NovelAI noise schedule", // NovelAI 노이즈 스케줄
  steps: "Steps", // 스텝
  scale: "CFG scale", // CFG 스케일
  cfgRescale: "CFG rescale", // CFG 리스케일
  qualityToggle: "Quality toggle / Variety+", // 품질 토글 / Variety+
  useOrder: "Use character order", // 캐릭터 순서 사용
  comfyBox: "ComfyUI",
  workflowId: "Workflow id",
  workflowIdHint: "Saved Lumiverse ComfyUI workflow. Empty = the active workflow.",
  workflowIdAria: "ComfyUI workflow id",
  timeout: "Generation timeout", // 생성 제한 시간
  timeoutAria: "Image generation timeout (s)", // Comfy UI 생성 제한 시간(초)
  unsupportedBox: "Unsupported connection", // (port)
  unsupportedNote: "This connection's provider is not supported. Inlay Illustrator generates images with NovelAI or ComfyUI connections only: select one above.",
  queueBox: "Queue and retries",
  queue: { title: "Pause between images", description: "Wait time between image requests (NovelAI allows one image at a time per account).", decrease: "1 second less", increase: "1 second more" }, // 이미지 생성 순차 큐
  retry: { title: "Automatic retries", description: "Retries only network and server errors. 0 disables.", decrease: "1 retry less", increase: "1 retry more" } // 생성 오류 자동 재시도
} as const;

/* ---------------------------------------------------------------------------------------------- */
/* Run logs (`Ywt` 138206)                                                                         */
/* ---------------------------------------------------------------------------------------------- */

export const LOG_LABELS = {
  description: "Shows recent run diagnostics, newest first.", // 최근 실행 진단을 최신순으로 표시합니다.
  keyFilter: "Log key filter", // 로그 키 필터
  keyPrefix: "Key", // 키
  levelFilter: "Log level filter",
  levelPrefix: "Level",
  all: (count: number) => `All (${count})`, // 전체 (N)
  allLevels: "All levels",
  copyFiltered: "Copy filtered results", // 필터 결과 복사
  clear: "Clear log", // 로그 비우기
  entryCopy: (scope: string) => `${scope} copy from this log to the latest`, // ${type} 로그부터 최신 로그까지 복사
  entryCopyTitle: "Copy from this log to the latest", // 이 로그부터 최신 로그까지 복사
  details: "Detail data", // 상세 데이터
  loadFailed: (message: string) => `Log load failed: ${message}`, // 로그 불러오기 실패: …
  loading: "Loading log", // 로그 불러오는 중
  empty: "No saved run logs", // 저장된 실행 로그가 없습니다
  filteredEmpty: "No logs for the selected filter", // 선택한 필터의 로그가 없습니다
  noMessage: "(no message)", // (message 없음)
  levels: { debug: "Debug", info: "Info", warn: "Warning", error: "Error" },
  /** Scope labels. Unknown scopes show the raw key. */
  scopes: {
    general: "Other", // 기타
    stream: "Streaming",
    image: "Image request",
    storage: "Storage",
    fork: "Streaming settings"
  } as Record<string, string>
} as const;
