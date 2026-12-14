import { cn } from '@/lib/utils';

export function LiveBadge({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 font-semibold tracking-wide text-red-600 uppercase',
        className,
      )}
    >
      <span className="relative flex h-2.5 w-2.5">
        <span className="animate-live-pulse absolute inline-flex h-full w-full rounded-full bg-red-500 motion-reduce:animate-none" />
        <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-red-500" />
      </span>
      Live
    </span>
  );
}
