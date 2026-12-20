import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';

describe('test toolchain', () => {
  it('runs vitest with jsdom and testing-library', () => {
    render(<button type="button">Scan text</button>);
    expect(screen.getByRole('button', { name: 'Scan text' })).toBeInTheDocument();
  });

  it('runs in jsdom with DOM assertions', () => {
    document.body.setAttribute('data-env', 'test');
    expect(document.body.getAttribute('data-env')).toBe('test');
  });
});
