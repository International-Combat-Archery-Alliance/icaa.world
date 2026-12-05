import { teamColorSegments } from '@/lib/teamColors';
import { cn } from '@/lib/utils';

interface TeamColorBarProps {
  colors: string[] | undefined;
  className?: string;
}

function TeamColorBar({ colors, className }: TeamColorBarProps) {
  if (!colors || colors.length === 0) {
    return null;
  }

  return (
    <span
      aria-hidden="true"
      className={cn(
        'block h-1.5 w-14 rounded-[2px] border border-black/15',
        className,
      )}
      style={{ background: teamColorSegments(colors) }}
    />
  );
}

export { TeamColorBar };
