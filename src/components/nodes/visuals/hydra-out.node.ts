import { defineNode } from '../define-node';
import { HydraOutControls, type HydraOutData } from './hydra-out-controls';

export default defineNode({
  id: 'hydra-out-node',
  title: 'Output',
  category: 'Visuals',
  icon: 'Monitor',
  order: 5,
  parameters: {},
  defaults: {
    buffer: 'o0',
    opacity: 0.45,
  } as HydraOutData,
  generate: (_values, input) => input,
  component: HydraOutControls,
});
