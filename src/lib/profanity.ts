import {
  RegExpMatcher,
  englishDataset,
  englishRecommendedTransformers,
} from 'obscenity';

const matcher = new RegExpMatcher({
  ...englishDataset.build(),
  ...englishRecommendedTransformers,
});

export function hasProfanity(text: string): boolean {
  return Boolean(text.trim() && matcher.hasMatch(text));
}
