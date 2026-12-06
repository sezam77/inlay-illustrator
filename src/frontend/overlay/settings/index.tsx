/** Settings pages of the overlay (navigation: SETTINGS_GROUPS in ../labels.ts). */
import type { SettingsSection } from "../labels.js";
import { ImageModelSettingsPage } from "./image-model.js";
import { LogsPage } from "./logs.js";
import { ForkDisplayPage, ForkInspectorPage, ForkStreamingPage } from "./fork.js";

export type SettingsPageProps = {
  section: SettingsSection;
};

export function SettingsPage({ section }: SettingsPageProps) {
  switch (section) {
    case "fork-streaming":
      return <ForkStreamingPage />;
    case "image-model":
      return <ImageModelSettingsPage />;
    case "fork-inspector":
      return <ForkInspectorPage />;
    case "fork-display":
      return <ForkDisplayPage />;
    case "logs":
      return <LogsPage />;
  }
}
