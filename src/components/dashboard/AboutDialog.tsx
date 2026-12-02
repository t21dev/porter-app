import { useState } from 'react';
import { Info, ArrowUpRight, RefreshCw, Check, ArrowDown, Loader2, RotateCw } from 'lucide-react';
import { GithubIcon } from '@/components/ui/github-icon';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { aboutConfig } from '@/config/about';
import { PorterMark } from '@/components/TitleBar';
import { useUpdateCheck, useUpdateMethod } from '@/hooks/useUpdateCheck';
import { Switch } from '@/components/ui/switch';
import { restartToUpdate } from '@/lib/updates';
import { useUpdateStore } from '@/store/updateStore';
import { useIsStorePackage } from '@/hooks/useIsStorePackage';
import { UpdateDialog } from './UpdateNotice';
import { cn } from '@/lib/utils';
import { useToast } from '@/hooks/use-toast';
import { t, tx } from '@/lib/i18n';

// The licence year starts the range; the current year closes it, so it never goes stale.
const firstYear = aboutConfig.license.year;
const thisYear = new Date().getFullYear();
const copyrightYears = thisYear > firstYear ? `${firstYear}-${thisYear}` : `${firstYear}`;

export function AboutDialog() {
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="ghost" size="icon" aria-label={t('About Porter')} title={t('About')}>
          <Info className="h-[15px] w-[15px]" />
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-sm gap-0 p-0">
        <DialogHeader className="space-y-0 px-6 pb-5 pt-6">
          <div className="flex items-center gap-3.5">
            <PorterMark className="h-10 w-10 shrink-0" />
            <div className="min-w-0">
              <DialogTitle className="text-[17px] leading-tight">{aboutConfig.app.name}</DialogTitle>
              <p className="mt-0.5 text-[12px] text-muted-foreground">
                {tx('Version {version}', {
                  version: <span className="font-mono tabular">{aboutConfig.app.version}</span>,
                })}
              </p>
            </div>
          </div>
          <DialogDescription className="pt-4 text-[13px] leading-relaxed">
            {t('A sleek, fast, and secure desktop port monitoring application.')}
          </DialogDescription>
          {aboutConfig.showTechStack && (
            <p className="pt-2 text-[12px] text-muted-foreground">{aboutConfig.techStack}</p>
          )}
        </DialogHeader>

        <UpdateRow />

        <div className="border-t border-border">
          <a
            href={aboutConfig.repository.url}
            target="_blank"
            rel="noopener noreferrer"
            className="group flex items-center justify-between px-6 py-3 text-[13px] text-foreground transition-colors duration-150 hover:bg-accent"
          >
            <span className="inline-flex items-center gap-2">
              <GithubIcon className="h-4 w-4 text-muted-foreground" />
              {t('View on GitHub')}
            </span>
            <ArrowUpRight className="h-3.5 w-3.5 text-subtle transition-transform duration-200 ease-out group-hover:-translate-y-px group-hover:translate-x-px group-hover:text-foreground" />
          </a>
          <a
            href={aboutConfig.organization.url}
            target="_blank"
            rel="noopener noreferrer"
            className="group flex items-center justify-between border-t border-border px-6 py-3 text-[13px] text-foreground transition-colors duration-150 hover:bg-accent"
          >
            <span className="text-muted-foreground">
              {tx('An open-source project of {org}', {
                org: <span className="font-medium text-foreground">{aboutConfig.organization.name}</span>,
              })}
            </span>
            <ArrowUpRight className="h-3.5 w-3.5 text-subtle transition-transform duration-200 ease-out group-hover:-translate-y-px group-hover:translate-x-px group-hover:text-foreground" />
          </a>
        </div>

        <div className="border-t border-border px-6 py-3">
          <p className="text-[11px] text-subtle">
            © {copyrightYears} {aboutConfig.license.holder} · {aboutConfig.license.type}
          </p>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function UpdateRow() {
  const { data: isStorePackage } = useIsStorePackage();
  if (isStorePackage === undefined) return null;
  if (isStorePackage) {
    return (
      <div className="border-t border-border px-6 py-3">
        <p className="text-[13px] text-muted-foreground">{t('Updates arrive through the Microsoft Store.')}</p>
      </div>
    );
  }
  return (
    <>
      <GitHubUpdateRow />
      <AutoInstallRow />
    </>
  );
}

/** "Install updates automatically", for copies that can install their own updates. */
function AutoInstallRow() {
  const { data: method } = useUpdateMethod();
  const { autoInstall, setAutoInstall } = useUpdateStore();
  if (!method) return null;
  return (
    <div className="flex items-start justify-between gap-4 border-t border-border px-6 py-3">
      <div className="min-w-0">
        <h3 id="auto-install-label" className="text-[13px] font-medium text-foreground">
          {t('Install updates automatically')}
        </h3>
        <p className="mt-0.5 text-[12px] text-muted-foreground">
          {method === 'portable'
            ? t('New versions download in the background and replace these files when Porter restarts. The data folder stays.')
            : t('New versions download in the background and install when Porter restarts.')}
        </p>
      </div>
      <Switch on={autoInstall} labelledBy="auto-install-label" onToggle={() => setAutoInstall(!autoInstall)} />
    </div>
  );
}

function GitHubUpdateRow() {
  const { data, isFetching: isBackgroundFetching, isError, refetch } = useUpdateCheck();
  const [notesOpen, setNotesOpen] = useState(false);
  const [isChecking, setIsChecking] = useState(false);
  const { toast } = useToast();
  const isFetching = isBackgroundFetching || isChecking;
  const { phase, version } = useUpdateStore();
  const installing = data?.available && version === data.latest && (phase === 'downloading' || phase === 'ready');

  const handleCheck = async () => {
    setIsChecking(true);
    // Keep the spinner visible long enough to read as a real check.
    const [result] = await Promise.all([refetch(), new Promise((r) => setTimeout(r, 700))]);
    setIsChecking(false);

    if (result.isError || !result.data) {
      toast({
        variant: 'destructive',
        title: t('Could not check for updates'),
        description: t('GitHub could not be reached. Check your connection and try again.'),
      });
    } else if (result.data.available) {
      setNotesOpen(true);
    } else {
      toast({
        title: t("You're up to date"),
        description: t('Porter {version} is the latest version.', { version: result.data.current }),
      });
    }
  };

  let status: React.ReactNode;
  if (installing && phase === 'ready') {
    status = (
      <span className="text-free">
        {tx('Version {version} is ready to install', {
          version: <span className="font-mono tabular">{data.latest}</span>,
        })}
      </span>
    );
  } else if (installing) {
    status = (
      <span className="inline-flex items-center gap-1.5">
        <Loader2 className="h-3.5 w-3.5 animate-spin" />
        {tx('Downloading {version}…', {
          version: <span className="font-mono tabular">{data.latest}</span>,
        })}
      </span>
    );
  } else if (isFetching) {
    status = t('Checking for updates…');
  } else if (isError) {
    status = t('Could not reach GitHub');
  } else if (data?.available) {
    status = (
      <span className="text-free">
        {tx('Version {version} is available', {
          version: <span className="font-mono tabular">{data.latest}</span>,
        })}
      </span>
    );
  } else if (data) {
    status = (
      <span className="inline-flex items-center gap-1.5">
        <Check className="h-3.5 w-3.5 text-free" />
        {t("You're up to date")}
      </span>
    );
  }

  return (
    <div className="flex items-center justify-between gap-3 border-t border-border px-6 py-3">
      <span className="text-[13px] text-muted-foreground">{status}</span>
      {installing ? (
        phase === 'ready' && (
          <button
            type="button"
            onClick={() => void restartToUpdate()}
            className="inline-flex h-7 shrink-0 items-center gap-1.5 rounded-md bg-primary px-2.5 text-[12px] font-medium text-primary-foreground transition-[background-color,scale] duration-150 ease-out hover:bg-primary/85 active:scale-[0.97]"
          >
            <RotateCw className="h-3.5 w-3.5" />
            {t('Restart now')}
          </button>
        )
      ) : data?.available && !isFetching ? (
        <>
          <button
            type="button"
            onClick={() => setNotesOpen(true)}
            className="inline-flex h-7 shrink-0 items-center gap-1.5 rounded-md bg-primary px-2.5 text-[12px] font-medium text-primary-foreground transition-[background-color,scale] duration-150 ease-out hover:bg-primary/85 active:scale-[0.97]"
          >
            <ArrowDown className="h-3.5 w-3.5" />
            {t('View update')}
          </button>
          <UpdateDialog info={data} open={notesOpen} onOpenChange={setNotesOpen} />
        </>
      ) : (
        <button
          type="button"
          onClick={handleCheck}
          disabled={isFetching}
          className="inline-flex h-7 shrink-0 items-center gap-1.5 rounded-md px-2.5 text-[12px] font-medium text-muted-foreground transition-colors duration-150 hover:bg-accent hover:text-foreground disabled:opacity-50"
        >
          <RefreshCw
            className={cn('h-3.5 w-3.5', isFetching && 'animate-spin')}
            style={{ animationDuration: '800ms' }}
          />
          {t('Check now')}
        </button>
      )}
    </div>
  );
}
