import presets from './tweakcn-themes.json';
import {
  christmasPreset,
  type SeasonalThemePreset,
} from '@/components/seasonal/christmas-theme';

const allPresets: SeasonalThemePreset[] = [christmasPreset, ...presets];

export const themes = allPresets.map((preset) => ({
  value: preset.name,
  label: preset.title,
  color: preset.light.primary,
  isNew: Boolean(preset.isNew),
  icon: preset.icon,
  featured: Boolean(preset.featured),
}));

function declarations(variables: Record<string, string>) {
  return Object.entries(variables)
    .map(([key, value]) => `--${key}:${value};`)
    .join('');
}

export const themeStyles: Record<string, string> = {};

for (const preset of allPresets) {
  const dark = declarations(preset.dark);
  themeStyles[preset.name] = `
    :root { ${declarations(preset.light)} }
    :root[data-theme='dark'] { ${dark} }
    @media (prefers-color-scheme: dark) {
      :root:not([data-theme]) { ${dark} }
    }
    ${preset.extraCss ?? ''}
  `;
}
