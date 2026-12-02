import { useMemo, useState } from 'react';
import SimpleBar from 'simplebar-react';
import { ArrowDown, Loader2, RotateCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { useAutoInstall, useUpdateCheck, useUpdateMethod } from '@/hooks/useUpdateCheck';
import { parseReleaseNotes, type NoteBlock } from '@/lib/releaseNotes';
import { dismissVersion, getDismissedVersion, openReleasePage, restartToUpdate, type UpdateInfo } from '@/lib/updates';
import { useUpdateStore } from '@/store/updateStore';
import { t, tx } from '@/lib/i18n';

const PILL =
  'mr-1 inline-flex h-7 items-center gap-1.5 rounded-full border border-free/25 bg-free/10 pl-2 pr-2.5 text-[11.5px] font-medium text-free transition-[background-color,scale] duration-150 ease-out hover:bg-free/15 active:scale-[0.97] focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-free/40 animate-in fade-in slide-in-from-right-2 duration-500';

/**
 * Title-bar pill shown when a newer release exists. With automatic installs
 * the update downloads quietly and the pill appears once it is ready, as
 * Restart to update.
 */
export function UpdateNotice() {
  useAutoInstall();
  const { data } = useUpdateCheck();
  const phase = useUpdateStore((s) => s.phase);
  const autoInstall = useUpdateStore((s) => s.autoInstall);
  const { data: method } = useUpdateMethod();
  const [open, setOpen] = useState(false);
  const [dismissed, setDismissed] = useState(getDismissedVersion);

  if (phase === 'ready') {
    return (
      <button
        type="button"
        onClick={() => void restartToUpdate()}
        className={PILL}
        title={t('The update is ready. Porter restarts to install it.')}
      >
        <RotateCw className="h-3 w-3" strokeWidth={2.25} />
        {t('Restart to update')}
      </button>
    );
  }
  if (!data?.available || dismissed === data.latest) return null;
  // Downloading on its own: nothing to do yet.
  if (method && autoInstall && phase === 'downloading') return null;

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={PILL}
        title={t('Porter {version} is available', { version: data.latest })}
      >
        <ArrowDown className="h-3 w-3" strokeWidth={2.25} />
        {t('Update')}
      </button>

      <UpdateDialog
        info={data}
        open={open}
        onOpenChange={setOpen}
        onLater={() => {
          dismissVersion(data.latest);
          setDismissed(data.latest);
          setOpen(false);
        }}
      />
    </>
  );
}

interface UpdateDialogProps {
  info: UpdateInfo;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onLater?: () => void;
}

export function UpdateDialog({ info, open, onOpenChange, onLater }: UpdateDialogProps) {
  const notes = useMemo(() => parseReleaseNotes(info.notes), [info.notes]);
  const { data: method } = useUpdateMethod();
  const { phase, error, install } = useUpdateStore();

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{t('Porter {version} is available', { version: info.latest })}</DialogTitle>
          <DialogDescription>
            {method
              ? tx('You have {version}. Porter downloads the update and installs it when it restarts; your pinned ports and settings are kept.', {
                  version: <span className="font-mono text-foreground tabular">{info.current}</span>,
                })
              : tx('You have {version}. Download the new installer to update; your pinned ports and settings are kept.', {
                  version: <span className="font-mono text-foreground tabular">{info.current}</span>,
                })}
          </DialogDescription>
        </DialogHeader>

        {notes.length > 0 && (
          <div className="min-w-0 overflow-hidden rounded-lg border border-border bg-background">
            <SimpleBar style={{ maxHeight: 256 }}>
              <div className="px-4 py-3">
                <ReleaseNotes blocks={notes} />
              </div>
            </SimpleBar>
          </div>
        )}

        {method && phase === 'failed' && error && (
          <p className="text-[12px] text-destructive" role="alert">
            {t(error)}
          </p>
        )}

        <DialogFooter>
          <Button variant="outline" size="sm" onClick={onLater ?? (() => onOpenChange(false))}>
            {t('Later')}
          </Button>
          {!method || phase === 'failed' ? (
            <Button size="sm" onClick={() => openReleasePage(info.url)}>
              <ArrowDown className="h-3.5 w-3.5" />
              {t('Download')}
            </Button>
          ) : phase === 'ready' ? (
            <Button size="sm" onClick={() => void restartToUpdate()}>
              <RotateCw className="h-3.5 w-3.5" />
              {t('Restart now')}
            </Button>
          ) : (
            <Button size="sm" disabled={phase === 'downloading'} onClick={() => void install(info.latest)}>
              {phase === 'downloading' ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <ArrowDown className="h-3.5 w-3.5" />
              )}
              {phase === 'downloading' ? t('Downloading…') : t('Install')}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Renders a GitHub release body; see `parseReleaseNotes` for what it keeps. */
function ReleaseNotes({ blocks }: { blocks: NoteBlock[] }) {
  return (
    <div className="space-y-1.5 text-[12.5px] leading-relaxed text-muted-foreground wrap-anywhere">
      {blocks.map((block, i) => {
        switch (block.type) {
          case 'heading':
            return (
              <p key={i} className="pt-1.5 text-[12px] font-semibold text-foreground first:pt-0">
                {block.text}
              </p>
            );
          case 'bullet':
            return (
              <p key={i} className="flex gap-2">
                <span className="mt-[9px] h-1 w-1 shrink-0 rounded-full bg-subtle" />
                <span className="min-w-0">{block.text}</span>
              </p>
            );
          case 'code':
            return (
              <pre
                key={i}
                className="whitespace-pre-wrap rounded-md border border-border bg-card px-2.5 py-2 font-mono text-[11px] leading-relaxed text-muted-foreground wrap-anywhere"
              >
                {block.text}
              </pre>
            );
          default:
            return <p key={i}>{block.text}</p>;
        }
      })}
    </div>
  );
}
