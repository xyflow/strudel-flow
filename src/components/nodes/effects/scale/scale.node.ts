import { defineNode } from '../../define-node';
import { ScaleNode } from './scale-node';
import { generatePattern, type ScaleData } from './scale';

export default defineNode({
  id: 'scale-node',
  title: 'Scale',
  category: 'Audio Effects',
  icon: 'Music',
  order: 2,
  parameters: {},
  defaults: {} as ScaleData,
  component: ScaleNode,
  generate: generatePattern,
});
