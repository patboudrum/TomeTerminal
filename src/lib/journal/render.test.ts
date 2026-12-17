import { describe, expect, it } from 'vitest';
import { renderMarkdown } from './render';

describe('preview', () => {
  it('renders Markdown, keeping single line breaks', () => {
    const html = renderMarkdown('## Night\n\n**one**\ntwo\n\n- three');
    expect(html).toContain('<h2>Night</h2>');
    expect(html).toContain('<strong>one</strong><br>\ntwo');
    expect(html).toContain('<li>three</li>');
  });

  it('shows raw HTML as text', () => {
    const html = renderMarkdown('<img src=x onerror=alert(1)>\n\n<script>alert(2)</script>');
    expect(html).not.toMatch(/<img|<script/);
    expect(html).toContain('&lt;script&gt;');
  });

  it('never makes something to follow', () => {
    const html = renderMarkdown(
      '[site](https://example.org/a"b) <https://example.org> [bad](javascript:alert(1))'
    );
    expect(html).not.toMatch(/<a[\s>]|href=/);
    expect(html).toContain('<span class="link" title="https://example.org/a%22b">site</span>');
    expect(html).not.toContain('title="javascript:');
  });

  it('never loads a picture', () => {
    const html = renderMarkdown('![a *map*](https://example.org/map.png)');
    expect(html).not.toContain('<img');
    expect(html).not.toContain('example.org');
    expect(html).toContain('<span class="image">a map</span>');
  });
});
