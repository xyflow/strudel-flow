import { AudioLines, SlidersHorizontal, Sparkles } from 'lucide-react';
import { nodeDefinitions } from '@/components/nodes/nodes';

const MENU_TITLE_OVERRIDES: Record<string, string> = {
  'expression-node': 'Custom',
  'hydra-node': 'Custom',
};

export const radialMenuItems = [
  { label: 'Sounds', category: 'Sounds', icon: AudioLines },
  { label: 'Effects', category: 'Audio Effects', icon: SlidersHorizontal },
  { label: 'Visuals', category: 'Visuals', icon: Sparkles },
].map((category) => ({
  ...category,
  items: Object.values(nodeDefinitions)
    .filter((node) => !node.menuHidden && node.category === category.category)
    .map((node) => ({
      ...node,
      menuLabel: MENU_TITLE_OVERRIDES[node.id] ?? node.title,
    })),
}));
