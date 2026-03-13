import { describe, it, expect } from 'vitest';
import { formatPrice } from './format';

describe('formatPrice', () => {
  it('formats cents as USD', () => {
    expect(formatPrice(1299)).toBe('$12.99');
  });

  it('handles zero', () => {
    expect(formatPrice(0)).toBe('$0.00');
  });

  it('handles single-digit cents', () => {
    expect(formatPrice(5)).toBe('$0.05');
  });

  it('handles large values with grouping', () => {
    expect(formatPrice(1234567)).toBe('$12,345.67');
  });
});
