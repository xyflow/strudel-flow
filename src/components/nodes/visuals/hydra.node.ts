import { defineNode } from '../define-node';
import {
  DEFAULT_HYDRA_CODE,
  HydraNodeControls,
  type HydraData,
} from './hydra-node';

export default defineNode({
  id: 'hydra-node',
  title: 'Hydra',
  category: 'Audio Effects',
  icon: 'Sparkles',
  order: 95,
  parameters: {},
  defaults: {
    code: DEFAULT_HYDRA_CODE,
    opacity: 0.45,
  } as HydraData,
  generate: (_values, input) => input,
  component: HydraNodeControls,
});
