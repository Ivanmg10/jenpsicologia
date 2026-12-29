import { describe, expect, it } from 'vitest';
import { meetUrl } from './meet';

describe('meetUrl', () => {
  it('takes a Meet address as copied, without https, or inside its invitation', () => {
    const url = 'https://meet.google.com/abc-defg-hij';
    for (const typed of [url, ' meet.google.com/abc-defg-hij ', 'http://meet.google.com/abc-defg-hij', `${url}?authuser=1`, `Consulta\nEnlace de la videollamada: ${url}\nO marca: +34 900`]) expect(meetUrl(typed)).toBe(url);
    expect(meetUrl('https://meet.google.com/lookup/abcdefg')).toBe('https://meet.google.com/lookup/abcdefg');
  });

  it('takes another service by its whole https address, and nothing else', () => {
    expect(meetUrl('https://zoom.us/j/123?pwd=x')).toBe('https://zoom.us/j/123?pwd=x');
    for (const typed of [undefined, '', '  ', 'abc-defg-hij', 'javascript:alert(1)', 'http://zoom.us/j/1', 'https://meet', 'https://a b.com', 'https://x@evil.com/']) expect(meetUrl(typed)).toBeNull();
    // A lookalike host is not Meet: it stays the address she typed.
    expect(meetUrl('https://meet.google.com.example/abc')).toBe('https://meet.google.com.example/abc');
  });
});
