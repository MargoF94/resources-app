import { describe, expect, test } from 'vitest';
import { cleanUrl, displayTitle, formatOf, isWebUrl, parsePasted, sourceOf, urlKey } from '../src/lib/links';

describe('formats', () => {
  test('Google files by their kind', () => {
    expect(formatOf('https://docs.google.com/document/d/1AbCdEfGhIjKlMnOp/edit')).toBe('doc');
    expect(formatOf('https://docs.google.com/spreadsheets/d/1AbCdEfGhIjKlMnOp/edit#gid=0')).toBe('sheet');
    expect(formatOf('https://docs.google.com/presentation/d/1AbCdEfGhIjKlMnOp/edit')).toBe('slides');
    expect(formatOf('https://drive.google.com/file/d/1AbCdEfGhIjKlMnOp/view?usp=sharing')).toBe('drive');
    expect(formatOf('https://drive.google.com/drive/u/0/folders/1AbCdEfGhIjKlMnOp')).toBe('folder');
  });

  test('Salesforce, files and videos', () => {
    expect(formatOf('https://trailhead.salesforce.com/content/learn/modules/data-cloud-basics')).toBe('trailhead');
    expect(formatOf('https://example.com/guide.PDF')).toBe('pdf');
    expect(formatOf('https://example.com/plan.xlsx')).toBe('spreadsheet');
    expect(formatOf('https://youtu.be/abc123')).toBe('video');
    expect(formatOf('https://www.salesforce.com/plus/experience/dreamforce')).toBe('video');
    expect(formatOf('https://myteam.slack.com/archives/C123/p456')).toBe('slack');
    expect(formatOf('https://help.salesforce.com/s/articleView?id=sf.c360_a_intro.htm&type=5')).toBe('web');
  });
});

describe('sources', () => {
  test('by host and path', () => {
    expect(sourceOf('https://help.salesforce.com/s/articleView?id=x')).toBe('Salesforce Help');
    expect(sourceOf('https://developer.salesforce.com/docs/data/data-cloud-dev/guide')).toBe('Salesforce Developers');
    expect(sourceOf('https://www.salesforce.com/blog/agentforce/')).toBe('Salesforce blog');
    expect(sourceOf('https://acme.my.salesforce.com/lightning/page/home')).toBe('Salesforce org');
    expect(sourceOf('https://docs.google.com/document/d/1AbCdEfGhIjKlMnOp/edit')).toBe('Google Drive');
    expect(sourceOf('https://fin.ai/help/en/articles/123')).toBe('Intercom / Fin');
    expect(sourceOf('https://unknown.example.org/page')).toBe('unknown.example.org');
  });
});

describe('the same page at different addresses', () => {
  test('Google files share a key whatever the view', () => {
    const a = urlKey('https://docs.google.com/document/d/1AbCdEfGhIjKlMnOp/edit?usp=sharing');
    expect(urlKey('https://docs.google.com/document/d/1AbCdEfGhIjKlMnOp/view#heading=h.x')).toBe(a);
    expect(urlKey('https://drive.google.com/open?id=1AbCdEfGhIjKlMnOp')).toBe(a);
    expect(urlKey('https://drive.google.com/file/d/1AbCdEfGhIjKlMnOp/view')).toBe(a);
  });

  test('tracking, www, http, trailing slash and #section are ignored', () => {
    const a = urlKey('https://www.salesforce.com/blog/data-360/?utm_source=x&utm_medium=y#intro');
    expect(a).toBe('salesforce.com/blog/data-360');
    expect(urlKey('http://salesforce.com/blog/data-360')).toBe(a);
  });

  test('parameters that choose the page are kept, in any order', () => {
    const a = urlKey('https://help.salesforce.com/s/articleView?id=sf.c360_a_intro.htm&type=5');
    expect(urlKey('https://help.salesforce.com/s/articleView?type=5&id=sf.c360_a_intro.htm')).toBe(a);
    expect(urlKey('https://help.salesforce.com/s/articleView?id=sf.other.htm&type=5')).not.toBe(a);
  });

  test('YouTube by video id', () => {
    expect(urlKey('https://youtu.be/abc123?si=zzz')).toBe(urlKey('https://www.youtube.com/watch?v=abc123&feature=share'));
  });

  test('single-page routes are pages of their own', () => {
    expect(urlKey('https://app.example.com/#/a')).not.toBe(urlKey('https://app.example.com/#/b'));
  });
});

describe('addresses', () => {
  test('https is added when left out; only web addresses count', () => {
    expect(cleanUrl(' docs.google.com/document/d/x ')).toBe('https://docs.google.com/document/d/x');
    expect(isWebUrl('javascript:alert(1)')).toBe(false);
    expect(isWebUrl('https://localhost')).toBe(false);
    expect(isWebUrl('https://help.salesforce.com')).toBe(true);
  });

  test('a title, or the address without https and www', () => {
    expect(displayTitle({ title: '', url: 'https://www.example.com/page/' })).toBe('example.com/page');
    expect(displayTitle({ title: ' Guide ', url: 'https://x.com' })).toBe('Guide');
  });
});

describe('pasted links', () => {
  test('plain addresses, titles before or after, Markdown and bullets', () => {
    const text = [
      'https://help.salesforce.com/s/articleView?id=sf.c360_a_intro.htm&type=5',
      'Identity resolution guide – https://example.com/ir',
      '- Agentforce basics: https://trailhead.salesforce.com/content/learn/modules/agentforce.',
      '[Data 360 slides](https://docs.google.com/presentation/d/1AbCdEfGhIjKlMnOp/edit)',
      'https://example.com/a https://example.com/b',
      'Spec\tdocs.google.com/document/d/1ZyXwVuTsRqPoNm/edit',
      'no link here',
      '(see https://example.com/wiki/Foo_(bar))',
    ].join('\n');
    expect(parsePasted(text)).toEqual([
      { url: 'https://help.salesforce.com/s/articleView?id=sf.c360_a_intro.htm&type=5', title: '' },
      { url: 'https://example.com/ir', title: 'Identity resolution guide' },
      { url: 'https://trailhead.salesforce.com/content/learn/modules/agentforce', title: 'Agentforce basics' },
      { url: 'https://docs.google.com/presentation/d/1AbCdEfGhIjKlMnOp/edit', title: 'Data 360 slides' },
      { url: 'https://example.com/a', title: '' },
      { url: 'https://example.com/b', title: '' },
      { url: 'https://docs.google.com/document/d/1ZyXwVuTsRqPoNm/edit', title: 'Spec' },
      { url: 'https://example.com/wiki/Foo_(bar)', title: '(see' },
    ]);
  });
});
