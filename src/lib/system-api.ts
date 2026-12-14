import { invoke } from "@tauri-apps/api/core";

export interface SystemInfo {
  appName: string;
  appVersion: string;
  tauriVersion: string;
  os: string;
  arch: string;
  dataDir: string;
  minimizeToTray: boolean;
}

export const systemApi = {
  getInfo: () => invoke<SystemInfo>("get_system_info"),
  setMinimizeToTray: (enabled: boolean) =>
    invoke<boolean>("set_minimize_to_tray", { enabled }),
  openDataDir: () => invoke<void>("open_data_dir"),
  resetWindowSize: () => invoke<void>("reset_window_size"),
};
