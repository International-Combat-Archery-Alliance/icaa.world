import { teamColorSegments } from '@/lib/teamColors';
import { cn } from '@/lib/utils';

interface TeamColorChipProps {
  colors: string[] | undefined;
  className?: string;
}

function TeamColorChip({ colors, className }: TeamColorChipProps) {
  if (!colors || colors.length === 0) {
    return null;
  }

  return (
    <span
      aria-hidden="true"
      className={cn(
        'inline-block h-3 w-5 shrink-0 rounded-[3px] border border-black/20',
        className,
      )}
      style={{ background: teamColorSegments(colors) }}
    />
  );
}

export { TeamColorChip };
