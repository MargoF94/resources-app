import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { isMhtml, mhtmlToHtml } from '../src/lib/mhtml';

// tests/fixtures/snapshot.mhtml: a tiny local test page saved by Chrome's snapshot (the same
// kind of file the Save a copy workflow makes), with a stylesheet and a picture.
describe('web archives', () => {
  test('a Chrome snapshot becomes one page with its styles and pictures inside', () => {
    const out = mhtmlToHtml(new Uint8Array(readFileSync('tests/fixtures/snapshot.mhtml')));
    expect(out.url).toBe('http://localhost:8765/index.html');
    expect(out.title).toBe('Local test page');
    expect(out.savedAt).toMatch(/^2026-12-01T/);
    expect(out.html).toContain('<h1>Hello from the test page</h1>');
    expect(out.html).toContain('added by script');
    expect(out.html).toMatch(/<link rel="stylesheet" href="data:text\/css;base64,/);
    expect(out.html).toMatch(/<img src="data:image\/svg\+xml;base64,/);
    expect(out.html).not.toContain('http://localhost:8765/dot.svg');
    const css = atob(out.html.match(/href="data:text\/css;base64,([^"]+)"/)![1]);
    expect(css).toContain('rgb(47, 90, 99)');
  });

  test('quoted-printable, base64, encoded subjects, &amp; addresses and cid: frames', () => {
    const b = 'XYZ';
    const png = btoa('PNGDATA');
    const mhtml = [
      'From: <Saved by Blink>',
      'Snapshot-Content-Location: https://example.com/a?x=1&y=2',
      'Subject: =?utf-8?Q?Caf=C3=A9_page?=',
      'Date: Mon, 30 Nov 2026 10:00:00 GMT',
      'MIME-Version: 1.0',
      'Content-Type: multipart/related;',
      '\ttype="text/html";',
      `\tboundary="${b}"`,
      '',
      `--${b}`,
      'Content-Type: text/html',
      'Content-Transfer-Encoding: quoted-printable',
      'Content-Location: https://example.com/a?x=1&y=2',
      '',
      '<p>Caf=C3=A9 <img src=3D"https://example.com/i.png?s=3D1&amp;t=3D2"> <iframe sr=',
      'c=3D"cid:frame-1@mhtml.blink"></iframe></p>',
      `--${b}`,
      'Content-Type: image/png',
      'Content-Transfer-Encoding: base64',
      'Content-Location: https://example.com/i.png?s=1&t=2',
      '',
      png,
      `--${b}`,
      'Content-Type: text/html',
      'Content-ID: <frame-1@mhtml.blink>',
      'Content-Transfer-Encoding: quoted-printable',
      '',
      '<b>inner frame</b>',
      `--${b}--`,
      '',
    ].join('\r\n');
    const out = mhtmlToHtml(new TextEncoder().encode(mhtml));
    expect(out.title).toBe('Café page');
    expect(out.url).toBe('https://example.com/a?x=1&y=2');
    expect(out.html).toContain('<p>Café <img src="data:image/png;base64,' + png + '">');
    const frame = out.html.match(/<iframe src="data:text\/html;base64,([^"]+)"/)![1];
    expect(atob(frame)).toBe('<b>inner frame</b>');
  });

  test('other files are refused; names and types are recognised', () => {
    expect(() => mhtmlToHtml(new TextEncoder().encode('<html></html>'))).toThrow(/not a web archive/);
    expect([isMhtml('page.mhtml'), isMhtml('x.MHT'), isMhtml('x.bin', 'multipart/related'), isMhtml('x.html', 'text/html')]).toEqual([true, true, true, false]);
  });
});
