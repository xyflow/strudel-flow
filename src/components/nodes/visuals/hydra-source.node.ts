import { defineNode } from '../define-node';
import { defaultParamsForOp } from '@/lib/hydra-catalog';
import { HydraSourceControls, type HydraOpData } from './hydra-op-controls';

export default defineNode({
  id: 'hydra-source-node',
  title: 'Source',
  category: 'Visuals',
  icon: 'Sparkles',
  order: 1,
  parameters: {},
  defaults: {
    op: 'osc',
    params: defaultParamsForOp('osc'),
    buffer: 'o0',
  } as HydraOpData,
  generate: (_values, input) => input,
  component: HydraSourceControls,
});
