import { defineNode } from '../define-node';
import {
  DEFAULT_HYDRA_CODE,
  HydraNodeControls,
  type HydraData,
} from './hydra-node';

export default {
  ...defineNode({
    id: 'hydra-node',
    title: 'Hydra Code',
    category: 'Visuals',
    icon: 'Code',
    order: 6,
    parameters: {},
    defaults: {
      code: DEFAULT_HYDRA_CODE,
      opacity: 0.45,
    } as HydraData,
    generate: (_values, input) => input,
    component: HydraNodeControls,
  }),
  menuHidden: true,
};
