/** English labels of the overlay shell and the drawer launcher. */
export const SHELL_LABELS = {
  appName: "Inlay Illustrator",
  close: "Close", // 닫기
  settings: "Inlay Illustrator settings", // Asset Maid 설정
  sidebarToggle: (label: string) => `${label} open/close`, // ${c} 열기/닫기
  sidebarClose: (label: string) => `${label} close`, // ${c} 닫기
  settingsList: "Settings list", // 설정 목록
  stopTask: "Stop task", // 작업 중지
  closeNotification: "Close notification", // 알림 닫기
  connectionFailed: "Could not reach the Inlay Illustrator backend.",
  retry: "Retry"
} as const;

export type SettingsSection = "fork-streaming" | "image-model" | "fork-inspector" | "fork-display" | "logs";

export const SETTINGS_GROUPS: Array<{ label: string; items: Array<{ id: SettingsSection; label: string }> }> = [
  {
    label: "Streaming",
    items: [
      { id: "fork-streaming", label: "Streaming mode" },
      { id: "image-model", label: "Image generation" }
    ]
  },
  {
    label: "Tools",
    items: [
      { id: "fork-inspector", label: "Prompt inspector" },
      { id: "logs", label: "Run logs" },
      { id: "fork-display", label: "Display" }
    ]
  }
];

export const DEFAULT_SETTINGS_SECTION: SettingsSection = "fork-streaming";

export const LAUNCHER_LABELS = {
  title: "Inlay Illustrator",
  subtitle: "Streaming-mode illustrations: the roleplay model writes image tags, the extension renders them.",
  open: "Open settings",
  status: "Status",
  backend: "Backend",
  ready: "Ready",
  connecting: "Connecting…",
  error: "Error",
  streaming: "Streaming mode",
  streamingHint: "Inject the instruction and render images from the tags the model writes.",
  imageProvider: "Image generation",
  notConnected: "No image connection",
  permissions: "Permissions",
  missing: (list: string) => `Missing: ${list}`
} as const;
