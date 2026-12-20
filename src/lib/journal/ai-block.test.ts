import { describe, expect, it } from 'vitest';
import { aiBlock, AI_MARK } from './ai-block';
import { renderForExport, renderMarkdown } from './render';
import type { Say } from './results';

const say: Say = { t: (key) => (key === 'ai.mark' ? 'Généré par IA' : key), number: String };

describe('aiBlock', () => {
  it('quotes the answer under a line that names the model', () => {
    expect(aiBlock('Un troll.\n\nIl attend.', 'mistral:7b', say)).toBe(
      `> **${AI_MARK} Généré par IA** · mistral:7b\n>\n> Un troll.\n>\n> Il attend.`
    );
  });

  it('says it even when the model is not known, and keeps its name from turning into format', () => {
    expect(aiBlock('x', undefined, say)).toBe(`> **${AI_MARK} Généré par IA**\n>\n> x`);
    expect(aiBlock('x', 'a*b', say)).toContain('a\\*b');
  });

  it('writes the lines of a text that came with Windows line ends, without the blanks around it', () => {
    expect(aiBlock('\r\n a\r\nb \r\n', 'm', say).split('\n')).toEqual([
      `> **${AI_MARK} Généré par IA** · m`,
      '>',
      '> a',
      '> b'
    ]);
  });

  it('is a quotation of a class of its own once shown, and only that one', () => {
    const html = renderMarkdown(aiBlock('Il **attend**.', 'm', say));
    expect(html).toContain('<blockquote class="ai-generated">');
    expect(html).toContain('<strong>attend</strong>');
    expect(renderForExport(aiBlock('x', 'm', say))).toContain('<blockquote class="ai-generated">');
    // A quotation of the player's, or one that only mentions the sign further in, is left alone.
    expect(renderMarkdown('> Salut')).toContain('<blockquote>');
    expect(renderMarkdown(`> **gras** ${AI_MARK}`)).toContain('<blockquote>');
    expect(renderMarkdown(`> ${AI_MARK} plain`)).toContain('<blockquote>');
    expect(renderMarkdown('> - liste')).toContain('<blockquote>');
  });

  it('cannot bring HTML or a link to follow in with it', () => {
    const html = renderMarkdown(aiBlock('<script>x</script> [a](https://example.org)', 'm', say));
    expect(html).not.toMatch(/<script|<a[\s>]|href=/);
  });
});
