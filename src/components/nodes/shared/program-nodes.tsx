import { defineNode } from '../define-node';
import { SamplesControls } from './samples-controls';
import { CodeControls } from './code-controls';

export const programNodes = [
  defineNode({
    id: 'samples-node',
    title: 'Samples',
    category: 'Synths',
    icon: 'Music',
    order: 10,
    parameters: {},
    defaults: {} as {
      source?: string;
      sampleMap?: Record<string, string | string[]>;
    },
    generate: (_values, input) => input,
    component: SamplesControls,
  }),
  defineNode({
    id: 'expression-node',
    title: 'Code',
    category: 'Instruments',
    icon: 'Code',
    parameters: {},
    defaults: { expression: '' } as { expression?: string },
    generate: ({ expression }, input) => {
      const code = (expression ?? '').trim();
      if (!code) return input;
      if (input) {
        return code.startsWith('.') ? `${input}${code}` : `${input}.${code}`;
      }
      return `(${code})`;
    },
    component: CodeControls,
  }),
  defineNode({
    id: 'note-node',
    title: 'Note',
    category: 'Audio Effects',
    icon: 'Code',
    parameters: {},
    defaults: { text: '' } as { text?: string },
    generate: (_values, input) => input,
    component: ({ values, onChange }) => (
      <div className="nodrag w-60 px-3 pt-0.5 pb-3">
        <textarea
          aria-label="Note"
          rows={3}
          placeholder="Notes..."
          value={values.text ?? ''}
          onChange={(event) => onChange({ text: event.target.value })}
          className="nodrag nopan w-full resize-y rounded-md border border-border/60 bg-muted/30 p-2 font-mono text-xs text-foreground outline-none placeholder:text-muted-foreground/60"
        />
      </div>
    ),
  }),
].map((definition) => ({
  ...definition,
  menuHidden: definition.id !== 'samples-node',
}));
