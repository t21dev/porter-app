import { useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { checkForUpdate, getUpdateMethod } from '@/lib/updates';
import { useUpdateStore } from '@/store/updateStore';
import { useIsStorePackage } from './useIsStorePackage';

const SIX_HOURS = 6 * 60 * 60 * 1000;

/**
 * Checks for a newer release on launch and every six hours. Store installs
 * skip it: the Store updates them.
 */
export function useUpdateCheck() {
  const { data: isStorePackage } = useIsStorePackage();
  return useQuery({
    queryKey: ['update-check'],
    queryFn: checkForUpdate,
    enabled: isStorePackage === false,
    staleTime: SIX_HOURS,
    refetchInterval: SIX_HOURS,
    refetchOnWindowFocus: false,
    retry: 1,
  });
}

/** How this copy installs updates itself, or null when Download opens the release page. */
export function useUpdateMethod() {
  return useQuery({
    queryKey: ['update-method'],
    queryFn: getUpdateMethod,
    staleTime: Infinity,
  });
}

/**
 * With "Install updates automatically" on (the default), a new version is
 * downloaded as soon as the check finds it, and goes in when Porter next
 * exits. Mounted once, in the title bar.
 */
export function useAutoInstall() {
  const { data } = useUpdateCheck();
  const { data: method } = useUpdateMethod();
  const autoInstall = useUpdateStore((s) => s.autoInstall);
  const install = useUpdateStore((s) => s.install);
  const phase = useUpdateStore((s) => s.phase);
  const version = useUpdateStore((s) => s.version);

  useEffect(() => {
    if (!data?.available || !method || !autoInstall) return;
    // A failed download isn't retried on its own until the next version.
    if (phase === 'failed' && version === data.latest) return;
    void install(data.latest);
  }, [data?.available, data?.latest, method, autoInstall, install, phase, version]);
}
