import { GithubIcon } from '@/components/ui/github-icon';
import { t, tx } from '@/lib/i18n';

export function Footer() {
  return (
    <footer className="py-4 mt-8 border-t border-border/40 bg-background">
      <div className="container px-6 mx-auto">
        <div className="flex gap-4 justify-center items-center">
          <p className="text-sm text-muted-foreground">
            {tx('An Opensource Project of {org}', {
              org: (
                <a
                  href="https://t21.dev"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-medium text-green-500 hover:underline"
                >
                  t21.dev
                </a>
              ),
            })}
          </p>
          <a
            href="https://github.com/t21dev/porter-app"
            target="_blank"
            rel="noopener noreferrer"
            className="transition-colors text-muted-foreground hover:text-green-500"
            aria-label={t('View on GitHub')}
          >
            <GithubIcon className="w-5 h-5" />
          </a>
        </div>
      </div>
    </footer>
  );
}
