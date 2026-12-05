import { teamColorSegments } from '@/lib/teamColors';
import { cn } from '@/lib/utils';

interface TeamColorDotProps {
  colors: string[] | undefined;
  className?: string;
}

function TeamColorDot({ colors, className }: TeamColorDotProps) {
  if (!colors || colors.length === 0) {
    return null;
  }

  return (
    <span
      aria-hidden="true"
      className={cn(
        'inline-block h-3.5 w-3.5 shrink-0 rounded-full border border-black/20',
        className,
      )}
      style={{ background: teamColorSegments(colors) }}
    />
  );
}

export { TeamColorDot };
