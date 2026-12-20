import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { App } from '../App';
import { ALL_KEY_IDS } from '../data/keymap';

describe('Phase 1 — Hardware Chassis & Keypad UI', () => {
  it('renders branding, solar cell, 2nd edition badge, and all 50 hardware buttons', () => {
    const { container } = render(<App />);

    expect(screen.getByText('CASIO')).toBeInTheDocument();
    expect(screen.getByText('fx-991ES PLUS')).toBeInTheDocument();
    expect(screen.getByText('NATURAL-V.P.A.M.')).toBeInTheDocument();
    expect(screen.getByText('2nd edition')).toBeInTheDocument();
    expect(screen.getByRole('img', { name: /4-cell solar panel/i })).toBeInTheDocument();

    for (const id of ALL_KEY_IDS) {
      expect(container.querySelector(`[data-key-id="${id}"]`)).not.toBeNull();
    }
    expect(ALL_KEY_IDS).toHaveLength(50);
  });

  it('renders 4 distinct metallic D-pad pill buttons and lime-green DEL/AC keys', () => {
    const { container } = render(<App />);
    const dpadButtons = container.querySelectorAll('.dpad-btn');
    expect(dpadButtons).toHaveLength(4);

    const del = container.querySelector('[data-key-id="DEL"]');
    const ac = container.querySelector('[data-key-id="AC"]');
    expect(del?.className).toContain('key-btn--green');
    expect(ac?.className).toContain('key-btn--green');
  });

  it('arms SHIFT and ALPHA indicators via buttons and keyboard shortcuts', () => {
    const { container } = render(<App />);
    fireEvent.keyDown(window, { key: 'Shift' });
    expect(container.querySelector('.shift-armed')).not.toBeNull();

    fireEvent.keyDown(window, { key: 'Alt' });
    expect(container.querySelector('.alpha-armed')).not.toBeNull();
    expect(container.querySelector('.shift-armed')).toBeNull();
  });
});
