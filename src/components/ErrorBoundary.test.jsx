import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import ErrorBoundary from './ErrorBoundary.jsx';

function Page({ crash }) {
  if (crash) throw new Error('page crashed');
  return <p>Page content</p>;
}

describe('ErrorBoundary', () => {
  it('recovers when the resetKey changes, without being remounted', () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { rerender } = render(
      <ErrorBoundary resetKey="/a" fallback={<p>Broken</p>}>
        <Page crash />
      </ErrorBoundary>,
    );
    expect(screen.getByText('Broken')).toBeTruthy();

    rerender(
      <ErrorBoundary resetKey="/b" fallback={<p>Broken</p>}>
        <Page />
      </ErrorBoundary>,
    );
    expect(screen.getByText('Page content')).toBeTruthy();
    error.mockRestore();
  });
});
