import { defineNode } from '../define-node';
import { defaultParamsForOp } from '@/lib/hydra-catalog';
import { HydraColorControls, type HydraOpData } from './hydra-op-controls';

export default defineNode({
  id: 'hydra-color-node',
  title: 'Color',
  category: 'Visuals',
  icon: 'Palette',
  order: 2,
  parameters: {},
  defaults: {
    op: 'color',
    params: defaultParamsForOp('color'),
  } as HydraOpData,
  generate: (_values, input) => input,
  component: HydraColorControls,
});
