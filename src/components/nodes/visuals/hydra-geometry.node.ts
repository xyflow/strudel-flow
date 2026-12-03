import { defineNode } from '../define-node';
import { defaultParamsForOp } from '@/lib/hydra-catalog';
import { HydraGeometryControls, type HydraOpData } from './hydra-op-controls';

export default defineNode({
  id: 'hydra-geometry-node',
  title: 'Geometry',
  category: 'Visuals',
  icon: 'Shapes',
  order: 3,
  parameters: {},
  defaults: {
    op: 'kaleid',
    params: defaultParamsForOp('kaleid'),
  } as HydraOpData,
  generate: (_values, input) => input,
  component: HydraGeometryControls,
});
