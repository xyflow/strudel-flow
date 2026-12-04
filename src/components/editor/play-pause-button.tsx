import { Loader2, Pause, Play } from 'lucide-react';
import { useAppStore } from '@/store/app-store';
import { ControlButton } from './control-button';

export function PlayPauseButton() {
  const isPlaying = useAppStore((state) => state.isPlaying);
  const loadingStatus = useAppStore((state) => state.loadingStatus);
  const toggle = useAppStore((state) => state.toggle);
  const isLoading = isPlaying && Boolean(loadingStatus);

  return (
    <ControlButton
      onClick={toggle}
      title={
        isLoading
          ? loadingStatus!
          : isPlaying
            ? 'Pause (Space)'
            : 'Play (Space)'
      }
      aria-pressed={isPlaying}
      className="size-8 rounded-md bg-primary p-0 text-primary-foreground hover:bg-primary/85 hover:text-primary-foreground sm:size-11"
    >
      {isLoading ? (
        <Loader2 className="size-4 animate-spin" />
      ) : !isPlaying ? (
        <Play className="ml-0.5 size-4 fill-current" />
      ) : (
        <Pause className="size-4 fill-current" />
      )}
    </ControlButton>
  );
}
