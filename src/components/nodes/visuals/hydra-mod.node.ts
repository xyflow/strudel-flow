import { defineNode } from '../define-node';
import { defaultParamsForOp } from '@/lib/hydra-catalog';
import { HydraModControls, type HydraOpData } from './hydra-op-controls';

export default defineNode({
  id: 'hydra-mod-node',
  title: 'Blend / Mod',
  category: 'Visuals',
  icon: 'Blend',
  order: 4,
  parameters: {},
  defaults: {
    op: 'modulate',
    params: defaultParamsForOp('modulate'),
    argumentSlots: [0],
  } as HydraOpData,
  generate: (_values, input) => input,
  component: HydraModControls,
});
