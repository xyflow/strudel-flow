import { defineNode } from '../../define-node';
import { ScaleNode } from './scale-node';
import { generatePattern, type ScaleData } from './scale';

export default defineNode({
  id: 'scale-node',
  title: 'Scale',
  category: 'Instruments',
  icon: 'Music',
  order: 5,
  parameters: {},
  defaults: {} as ScaleData,
  component: ScaleNode,
  generate: generatePattern,
});
