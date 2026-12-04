import { Maximize, Minus, Plus } from 'lucide-react';
import { Panel, useReactFlow, PanelProps } from '@xyflow/react';
import { cn } from '@/lib/utils';
import { ControlButton } from './control-button';
import { fitViewOptions } from './fit-view-options';

type ZoomSliderProps = Omit<PanelProps, 'children'>;
export function ZoomSlider({ className, ...props }: ZoomSliderProps) {
  const { zoomIn, zoomOut, fitView } = useReactFlow();
  return (
    <Panel
      className={cn(
        'm-3! flex rounded-md border border-border/60 bg-card/90 p-0.5 sm:m-6! sm:p-1',
        className,
      )}
      {...props}
    >
      <ControlButton
        title="Zoom out"
        onClick={() => zoomOut({ duration: 200 })}
        className="hidden sm:inline-flex"
      >
        <Minus className="size-4" />
      </ControlButton>
      <ControlButton
        title="Fit patch"
        onClick={() => fitView({ ...fitViewOptions, duration: 300 })}
      >
        <Maximize className="size-4" />
      </ControlButton>
      <ControlButton
        title="Zoom in"
        onClick={() => zoomIn({ duration: 200 })}
        className="hidden sm:inline-flex"
      >
        <Plus className="size-4" />
      </ControlButton>
    </Panel>
  );
}
