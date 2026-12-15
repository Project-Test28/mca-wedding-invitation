import { afterEach, describe, expect, it, vi } from 'vitest';
import { copyText, shareInvitation, whatsappLink } from '../../src/lib/share';

const data = { title: 'دعوة', text: 'يسعدنا حضوركم', url: 'https://example.github.io/mca-wedding-invitation/' };
const define = (name: string, value: unknown) => Object.defineProperty(navigator, name, { value, configurable: true });
const defineExec = (value: unknown) => Object.defineProperty(document, 'execCommand', { value, configurable: true });

afterEach(() => {
  define('share', undefined);
  define('clipboard', undefined);
  defineExec(undefined);
});

describe('sharing', () => {
  it('uses the system share sheet when there is one', async () => {
    const share = vi.fn().mockResolvedValue(undefined);
    define('share', share);
    expect(await shareInvitation(data)).toBe('shared');
    expect(share).toHaveBeenCalledWith(data);
  });

  it('stays quiet when the visitor closes the share sheet', async () => {
    define('share', vi.fn().mockRejectedValue(new DOMException('closed', 'AbortError')));
    expect(await shareInvitation(data)).toBe('cancelled');
  });

  it('copies the link when sharing is missing or fails', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    define('clipboard', { writeText });
    expect(await shareInvitation(data)).toBe('copied');
    define('share', vi.fn().mockRejectedValue(new DOMException('no', 'NotAllowedError')));
    expect(await shareInvitation(data)).toBe('copied');
    expect(writeText).toHaveBeenCalledWith(data.url);
  });

  it('falls back to execCommand, and reports a real failure', async () => {
    define('clipboard', { writeText: vi.fn().mockRejectedValue(new Error('denied')) });
    const exec = vi.fn().mockReturnValue(true);
    defineExec(exec);
    expect(await copyText('نص')).toBe(true);
    expect(exec).toHaveBeenCalledWith('copy');
    expect(document.querySelector('textarea')).toBeNull();
    defineExec(vi.fn().mockReturnValue(false));
    expect(await shareInvitation(data)).toBe('failed');
  });

  it('encodes the WhatsApp message', () => {
    const link = new URL(whatsappLink(data));
    expect(link.origin + link.pathname).toBe('https://wa.me/');
    expect(link.searchParams.get('text')).toBe(`${data.title}\n${data.text}\n${data.url}`);
  });
});
