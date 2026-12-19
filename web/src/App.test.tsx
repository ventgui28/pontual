import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { App } from './App';

describe('App', () => {
  it('shows the title and the data attribution', () => {
    render(<App />);

    expect(screen.getByRole('heading', { level: 1, name: 'Pontual' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'CC BY 4.0' })).toBeInTheDocument();
  });
});
