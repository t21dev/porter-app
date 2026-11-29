import { create } from 'zustand';

const KEY = 'porter-show-connections';
const PINNED_ONLY_KEY = 'porter-pinned-only';
const UDP_KEY = 'porter-show-udp';
const ADVICE_KEY = 'porter-show-advice';

function read(key: string = KEY, fallback = false): boolean {
  try {
    const value = localStorage.getItem(key);
    return value === null ? fallback : value === 'true';
  } catch {
    return fallback;
  }
}

function write(key: string, value: boolean) {
  try {
    localStorage.setItem(key, String(value));
  } catch {
    /* storage blocked: keep it for this session */
  }
}

interface ScanState {
  /**
   * Also list the local port of every connection this machine has open, not
   * just listening ports. Off by default: it is most of the list on a normal
   * desktop, nothing you can free up, and costs a process lookup per row.
   */
  showConnections: boolean;
  setShowConnections: (value: boolean) => void;
  /**
   * Show only pinned ports: no Other ports section, and search and the counts
   * cover pinned ports alone. Off by default.
   */
  pinnedOnly: boolean;
  setPinnedOnly: (value: boolean) => void;
  /**
   * List UDP sockets in Pinned and Other ports too. Off by default: on a
   * desktop most are programs' own outgoing sockets. The Exposed view always
   * includes UDP, since exposure is what it is for.
   */
  showUdp: boolean;
  setShowUdp: (value: boolean) => void;
  /**
   * Porter's advice: the warning banner, the Exposed view, risk chips and
   * reach on rows, and the explanation under a row. On by default; off makes
   * Porter a plain port list. Service names stay either way.
   */
  showAdvice: boolean;
  setShowAdvice: (value: boolean) => void;
}

export const useScanStore = create<ScanState>((set) => ({
  showConnections: read(),
  setShowConnections: (value) => {
    write(KEY, value);
    set({ showConnections: value });
  },
  pinnedOnly: read(PINNED_ONLY_KEY),
  setPinnedOnly: (value) => {
    write(PINNED_ONLY_KEY, value);
    set({ pinnedOnly: value });
  },
  showUdp: read(UDP_KEY),
  setShowUdp: (value) => {
    write(UDP_KEY, value);
    set({ showUdp: value });
  },
  showAdvice: read(ADVICE_KEY, true),
  setShowAdvice: (value) => {
    write(ADVICE_KEY, value);
    set({ showAdvice: value });
  },
}));
