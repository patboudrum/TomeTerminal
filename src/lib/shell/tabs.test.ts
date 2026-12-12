import { describe, expect, it } from 'vitest';
import { adjacentTab, closeTab, INITIAL_TABS, openTab, type Tabs } from './tabs';

const open: Tabs = ['dashboard', 'dice', 'tables', 'oracles'];

describe('openTab', () => {
  it('starts with the dashboard only', () => {
    expect(INITIAL_TABS).toEqual(['dashboard']);
  });

  it('appends a new tab', () => {
    expect(openTab(INITIAL_TABS, 'dice')).toEqual(['dashboard', 'dice']);
  });

  it('does not duplicate an open tab', () => {
    expect(openTab(open, 'dice')).toBe(open);
  });
});

describe('closeTab', () => {
  it('keeps the active tab when another one is closed', () => {
    expect(closeTab(open, 'dice', 'oracles')).toEqual({
      tabs: ['dashboard', 'tables', 'oracles'],
      active: 'oracles'
    });
  });

  it('activates the right neighbour of the closed active tab', () => {
    expect(closeTab(open, 'dice', 'dice').active).toBe('tables');
  });

  it('activates the left neighbour when the last tab is closed', () => {
    expect(closeTab(open, 'oracles', 'oracles').active).toBe('tables');
  });

  it('falls back to the dashboard', () => {
    expect(closeTab(['dashboard', 'dice'], 'dice', 'dice')).toEqual({
      tabs: ['dashboard'],
      active: 'dashboard'
    });
  });

  it('never closes the dashboard', () => {
    expect(closeTab(open, 'dashboard', 'dashboard')).toEqual({ tabs: open, active: 'dashboard' });
  });

  it('ignores a tab that is not open', () => {
    expect(closeTab(open, 'sheets', 'dice')).toEqual({ tabs: open, active: 'dice' });
  });
});

describe('adjacentTab', () => {
  it('goes to the next and previous tab, round the ends', () => {
    expect(adjacentTab(open, 'dice', 1)).toBe('tables');
    expect(adjacentTab(open, 'dice', -1)).toBe('dashboard');
    expect(adjacentTab(open, 'oracles', 1)).toBe('dashboard');
    expect(adjacentTab(open, 'dashboard', -1)).toBe('oracles');
  });

  it('goes home from a tab that is not open', () => {
    expect(adjacentTab(open, 'sheets', 1)).toBe('dashboard');
  });
});
