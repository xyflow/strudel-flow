import { defineNode } from '../../define-node';
import { SamplesControls } from './samples-controls';

export default defineNode({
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
});
