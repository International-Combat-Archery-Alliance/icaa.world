import { teamColorBackground } from '@/lib/teamColors';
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
      className={cn('block h-0.5 w-full rounded-full', className)}
      style={{ background: teamColorBackground(colors) }}
    />
  );
}

export { TeamColorBar };
