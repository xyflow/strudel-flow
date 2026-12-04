import { useEffect, useState } from 'react';
import type { CustomControlsProps } from '../../types';
import {
  NOTES,
  DEFAULTS,
  createDefaultGrid,
  type PadData,
  type PadMode,
} from './pad';
import { getSchedulerNow } from '@/lib/strudel/compiler';
import { useAppStore } from '@/store/app-store';
import { CellState, ModifierDropdown } from './modifiers';
import { PadSettingsAccordion } from './pad-controls';

export function PadNode({
  values: data,
  onChange,
  isPlaying,
  isMuted,
}: CustomControlsProps<PadData>) {
  const [activeStep, setActiveStep] = useState(-1);
  const steps = typeof data.steps === 'number' ? data.steps : DEFAULTS.steps;

  useEffect(() => {
    if (!isPlaying || isMuted) {
      setActiveStep(-1);
      return;
    }
    let rafId: number;
    const tick = () => {
      const now = getSchedulerNow();
      setActiveStep(now > 0 ? Math.floor((now % 1) * steps) : -1);
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [steps, isPlaying, isMuted]);

  const mode: PadMode = data.mode || DEFAULTS.mode;
  const grid = data.grid || createDefaultGrid();
  const columnModifiers = data.columnModifiers || {};
  const columnModes = data.columnModes || {};

  const handleToggleNoteCell = (stepIdx: number, noteIdx: number) => {
    const nextGrid = grid.map((row) => [...row]);
    const turningOn = !nextGrid[stepIdx][noteIdx];
    nextGrid[stepIdx][noteIdx] = turningOn;
    onChange({ grid: nextGrid });
    if (turningOn && !isMuted) {
      useAppStore.getState().ensurePlaying();
    }
  };

  const handleColumnModifierSelect = (stepIdx: number, modifier: CellState) => {
    const next = { ...columnModifiers };
    if (modifier.type === 'off') delete next[stepIdx];
    else next[stepIdx] = modifier;
    onChange({ columnModifiers: next });
  };

  const handleColumnModeSelect = (stepIdx: number, nextMode?: PadMode) => {
    const next = { ...columnModes };
    if (!nextMode) delete next[stepIdx];
    else next[stepIdx] = nextMode;
    onChange({ columnModes: next });
  };

  return (
    <div className="flex w-max max-w-full flex-col gap-2 overflow-hidden rounded-lg bg-card p-3 text-card-foreground">
      <div className="nodrag flex w-full gap-1">
        {Array.from({ length: steps }, (_, stepIdx) => {
          const isCurrentStep = stepIdx === activeStep;
          return (
            <div key={stepIdx} className="flex flex-col items-center gap-1">
              {NOTES.map((note, noteIdx) => {
                const on = grid[stepIdx]?.[noteIdx] || false;
                return (
                  <button
                    key={noteIdx}
                    type="button"
                    className={`${getButtonClasses(on)} h-10 w-11 ${
                      isCurrentStep ? 'ring-1 ring-primary/60' : ''
                    }`}
                    onClick={() => handleToggleNoteCell(stepIdx, noteIdx)}
                    aria-pressed={on}
                    title={`Note ${note}, Step ${stepIdx + 1}`}
                  />
                );
              })}
              <ModifierDropdown
                currentState={columnModifiers[stepIdx] || { type: 'off' }}
                onModifierSelect={(modifier) =>
                  handleColumnModifierSelect(stepIdx, modifier)
                }
                stepMode={columnModes[stepIdx]}
                onStepModeSelect={(stepMode) =>
                  handleColumnModeSelect(stepIdx, stepMode)
                }
              />
            </div>
          );
        })}
      </div>

      <div className="w-full max-w-full overflow-hidden">
        <PadSettingsAccordion
          steps={steps}
          onStepsChange={(nextSteps) => onChange({ steps: nextSteps })}
          mode={mode}
          onModeChange={(nextMode) => onChange({ mode: nextMode })}
        />
      </div>
    </div>
  );
}

const getButtonClasses = (isPressed: boolean) => {
  const base =
    'cursor-pointer border border-white/5 transition-[background-color,box-shadow,transform] ease-out duration-150 rounded-md text-xs font-mono select-none active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring motion-reduce:transition-none';
  return `${base} ${isPressed ? 'bg-primary' : 'bg-muted hover:bg-muted-foreground/30'}`;
};
