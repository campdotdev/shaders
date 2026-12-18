import type { ThemeRegistration } from 'shiki';

const plain = 'var(--code-plain)';
const keyword = 'var(--code-keyword)';
const name = 'var(--code-name)';
const literal = 'var(--code-literal)';
const prop = 'var(--code-prop)';
const punctuation = 'var(--code-punctuation)';
const comment = 'var(--code-comment)';

export const CODE_THEME_NAME = 'shaders';

export const CODE_THEME: ThemeRegistration = {
  name: CODE_THEME_NAME,
  type: 'dark',
  colors: {
    'editor.foreground': plain,
    'editor.background': 'var(--code-bg)',
  },
  tokenColors: [
    {
      scope: ['keyword', 'storage.type', 'storage.modifier', 'variable.language'],
      settings: { foreground: keyword },
    },
    { scope: 'keyword.operator', settings: { foreground: punctuation } },
    {
      scope: ['keyword.operator.new', 'keyword.operator.expression'],
      settings: { foreground: keyword },
    },
    { scope: ['punctuation', 'meta.brace'], settings: { foreground: punctuation } },
    { scope: ['string', 'punctuation.definition.string'], settings: { foreground: literal } },
    { scope: ['constant.numeric', 'constant.language'], settings: { foreground: literal } },
    {
      scope: ['entity.name.tag', 'entity.name.function', 'support.function'],
      settings: { foreground: name },
    },
    {
      scope: ['entity.other.attribute-name', 'support.type.property-name.json'],
      settings: { foreground: prop },
    },
    { scope: ['comment', 'punctuation.definition.comment'], settings: { foreground: comment } },
  ],
};
