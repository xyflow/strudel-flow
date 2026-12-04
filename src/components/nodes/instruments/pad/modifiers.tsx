import { useState } from 'react';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';

export type CellState = { type: 'off' } | { type: 'modifier'; value: string };
export type StepGroupMode = 'arp' | 'chord' | 'alt';

const DEFAULT_MODIFIER_GROUPS = {
  Replicate: [
    { value: '!2', label: '!2' },
    { value: '!3', label: '!3' },
    { value: '!4', label: '!4' },
  ],
  Slow: [
    { value: '/2', label: '/2' },
    { value: '/3', label: '/3' },
    { value: '/4', label: '/4' },
  ],
  Elongate: [
    { value: '@2', label: '@2' },
    { value: '@3', label: '@3' },
    { value: '@4', label: '@4' },
  ],
  Speed: [
    { value: '*2', label: '*2' },
    { value: '*3', label: '*3' },
    { value: '*4', label: '*4' },
  ],
};

const GROUP_MODE_LABELS: Record<StepGroupMode, string> = {
  arp: '[ ]',
  chord: '[,]',
  alt: '< >',
};

interface ModifierDropdownProps {
  currentState: CellState;
  onModifierSelect: (modifier: CellState) => void;
  modifierGroups?: Record<string, { value: string; label: string }[]>;
  stepMode?: StepGroupMode;
  onStepModeSelect?: (mode?: StepGroupMode) => void;
}

export function ModifierDropdown({
  currentState,
  onModifierSelect,
  modifierGroups,
  stepMode,
  onStepModeSelect,
}: ModifierDropdownProps) {
  const [isOpen, setIsOpen] = useState(false);

  const modText = currentState.type === 'modifier' ? currentState.value : '';
  const modeText = stepMode ? GROUP_MODE_LABELS[stepMode] : '';
  const displayText = [modeText, modText].filter(Boolean).join('') || '○';
  const active = currentState.type === 'modifier' || Boolean(stepMode);

  return (
    <Popover open={isOpen} onOpenChange={setIsOpen}>
      <PopoverTrigger asChild>
        <button
          aria-label={active ? `Step variation ${displayText}` : 'Step variation'}
          className={`h-6 w-11 select-none rounded-lg font-mono text-[10px] transition-colors duration-150 ${
            !active
              ? 'text-muted-foreground/50 hover:bg-muted hover:text-foreground'
              : 'bg-primary/15 text-primary'
          }`}
        >
          {displayText}
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-40 p-2" align="start">
        <div className="space-y-1">
          {onStepModeSelect && (
            <div className="pb-1.5">
              <div className="mb-1 px-2 text-xs font-medium text-muted-foreground">
                Group
              </div>
              <div className="grid grid-cols-3 gap-1">
                {(['arp', 'chord', 'alt'] as const).map((option) => (
                  <button
                    key={option}
                    type="button"
                    className={`rounded px-1.5 py-1 font-mono text-[11px] hover:bg-muted ${
                      stepMode === option
                        ? 'bg-primary/15 font-semibold text-primary'
                        : 'text-muted-foreground'
                    }`}
                    onClick={() => {
                      onStepModeSelect(stepMode === option ? undefined : option);
                      setIsOpen(false);
                    }}
                  >
                    {GROUP_MODE_LABELS[option]}
                  </button>
                ))}
              </div>
            </div>
          )}

          <button
            className={`w-full rounded px-2 py-1 text-left text-xs hover:bg-muted ${
              currentState.type === 'off' ? 'bg-muted font-medium' : ''
            }`}
            onClick={() => {
              onModifierSelect({ type: 'off' });
              setIsOpen(false);
            }}
          >
            None
          </button>

          {Object.entries(modifierGroups || DEFAULT_MODIFIER_GROUPS).map(
            ([groupName, modifiers]) => (
              <div key={groupName} className="border-t pt-2">
                <div className="mb-1 px-2 text-xs font-medium text-muted-foreground">
                  {groupName}
                </div>
                {modifiers.map((mod) => (
                  <button
                    key={mod.value}
                    className={`w-full rounded px-2 py-1 text-left text-xs hover:bg-muted ${
                      currentState.type === 'modifier' &&
                      currentState.value === mod.value
                        ? 'bg-muted font-medium'
                        : ''
                    }`}
                    onClick={() => {
                      onModifierSelect({ type: 'modifier', value: mod.value });
                      setIsOpen(false);
                    }}
                  >
                    {mod.label}
                  </button>
                ))}
              </div>
            ),
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}
