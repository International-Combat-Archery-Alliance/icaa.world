import { teamColorGradient, teamInitials } from '@/lib/teamColors';
import { cn } from '@/lib/utils';

const FALLBACK_BACKGROUND = '#CBD5E1';
const FALLBACK_TEXT = '#334155';

interface TeamInitialsBadgeProps {
  name: string;
  colors: string[] | undefined;
  className?: string;
}

function TeamInitialsBadge({
  name,
  colors,
  className,
}: TeamInitialsBadgeProps) {
  if (!colors || colors.length === 0) {
    return (
      <span
        aria-hidden="true"
        className={cn(
          'inline-grid h-6 w-6 shrink-0 place-items-center rounded-md text-[10px] font-bold',
          className,
        )}
        style={{
          backgroundColor: FALLBACK_BACKGROUND,
          color: FALLBACK_TEXT,
          textShadow: '0 1px 1px rgb(255 255 255 / 0.35)',
        }}
      >
        {teamInitials(name)}
      </span>
    );
  }

  return (
    <span
      aria-hidden="true"
      className={cn(
        'inline-grid h-6 w-6 shrink-0 place-items-center rounded-md text-[10px] font-bold text-white ring-1 ring-black/10',
        className,
      )}
      style={{
        background: teamColorGradient(colors),
        textShadow: '0 1px 2px rgb(0 0 0 / 0.7)',
      }}
    >
      {teamInitials(name)}
    </span>
  );
}

export { TeamInitialsBadge };
