import { invoke } from '@tauri-apps/api/core';
import { open } from '@tauri-apps/plugin-shell';
import { aboutConfig } from '@/config/about';

const DISMISSED_KEY = 'porter-dismissed-update';
const AUTO_INSTALL_KEY = 'porter-install-updates';

export interface UpdateInfo {
  available: boolean;
  current: string;
  latest: string;
  url: string;
  notes: string;
  publishedAt?: string;
}

/**
 * How this copy of Porter installs an update itself: the setup program, the
 * portable zip, the macOS app or the AppImage. `null` for the MSI, Scoop,
 * Homebrew, .deb and .rpm, where Download opens the release page instead.
 */
export type UpdateMethod = 'setup' | 'portable' | 'mac' | 'appimage' | null;

interface Check {
  current: string;
  available: boolean;
  latest: { version: string; url: string; notes: string; published: string };
}

/**
 * Asks Porter's website, GitHub's API and github.com's latest-release page at
 * once (src-tauri/src/updater.rs); the newest answer wins, so GitHub's request
 * limit never leaves the check without an answer.
 */
export async function checkForUpdate(): Promise<UpdateInfo> {
  const check = await invoke<Check>('check_latest');
  return {
    available: check.available,
    current: check.current,
    latest: check.latest.version,
    url: check.latest.url || `${aboutConfig.repository.url}/releases/latest`,
    notes: check.latest.notes,
    publishedAt: check.latest.published || undefined,
  };
}

export function getUpdateMethod(): Promise<UpdateMethod> {
  return invoke<UpdateMethod>('update_method').catch(() => null);
}

/** Downloads `version` and checks it against the release's SHA256SUMS.txt. It installs when Porter exits. */
export function downloadUpdate(version: string): Promise<void> {
  return invoke('download_update', { version });
}

/** Exits, installs the downloaded update and opens the new version. */
export function restartToUpdate(): Promise<void> {
  return invoke('restart_to_update');
}

export async function openReleasePage(url: string) {
  try {
    await open(url);
  } catch {
    window.open(url, '_blank', 'noopener,noreferrer');
  }
}

export function getDismissedVersion(): string | null {
  try {
    return localStorage.getItem(DISMISSED_KEY);
  } catch {
    return null;
  }
}

export function dismissVersion(version: string) {
  try {
    localStorage.setItem(DISMISSED_KEY, version);
  } catch {
    // Storage unavailable; the pill simply reappears next launch.
  }
}

/** "Install updates automatically": on unless turned off. */
export function getAutoInstall(): boolean {
  try {
    return localStorage.getItem(AUTO_INSTALL_KEY) !== 'false';
  } catch {
    return true;
  }
}

export function saveAutoInstall(on: boolean) {
  try {
    localStorage.setItem(AUTO_INSTALL_KEY, String(on));
  } catch {
    // Storage unavailable: kept for this session only.
  }
}
