// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { mount } from '@vue/test-utils';
import { createSquareArena } from '@color-link/shared';
import GameBoard from './GameBoard.vue';

describe('GameBoard', () => {
  it('renders coordinate-based alternating checkerboard tiles', () => {
    const wrapper = mount(GameBoard, { props: { arena: createSquareArena(3) } });
    expect(wrapper.findAll('.board-cell')).toHaveLength(9);
    expect(wrapper.findAll('.board-cell.dark')).toHaveLength(4);
    expect(wrapper.get('[data-testid="board-cell-0-0"]').classes()).not.toContain('dark');
    expect(wrapper.get('[data-testid="board-cell-1-0"]').classes()).toContain('dark');
    expect(wrapper.get('[data-testid="board-cell-0-1"]').classes()).toContain('dark');
  });
  it('emits logical coordinates rather than pixel positions', async () => {
    const wrapper = mount(GameBoard, { props: { arena: createSquareArena(3), interactive: true } });
    await wrapper.get('[data-testid="board-cell-2-1"]').trigger('click');
    expect(wrapper.emitted('cell')).toEqual([[{ x: 2, y: 1 }]]);
  });
  it('disables off-map cells in play but permits them in the shape editor', async () => {
    const arena = createSquareArena(3); arena.cells = arena.cells.filter(cell => cell.x !== 1 || cell.y !== 1);
    const wrapper = mount(GameBoard, { props: { arena, interactive: true } });
    const hole = wrapper.get('[data-testid="board-cell-1-1"]');
    expect(hole.attributes('disabled')).toBeDefined();
    await hole.trigger('click');
    expect(wrapper.emitted('cell')).toBeUndefined();
    await wrapper.setProps({ showInactive: true });
    await hole.trigger('click');
    expect(wrapper.emitted('cell')).toEqual([[{ x: 1, y: 1 }]]);
  });
  it('labels colored pieces and renders saved path geometry', () => {
    const wrapper = mount(GameBoard, { props: { arena: createSquareArena(3), pieces: [{ x: 0, y: 0, color: 'A' }], paths: [{ color: 'A', cells: [{ x: 0, y: 0 }, { x: 1, y: 0 }] }] } });
    expect(wrapper.get('.board-piece').attributes('data-color')).toBe('A');
    expect(wrapper.get('.board-piece').text()).toBe('');
    expect(wrapper.get('[data-testid="board-cell-0-0"]').attributes('aria-label')).toContain('color A');
    expect(wrapper.get('polyline').attributes('points')).toBe('0.5,0.5 1.5,0.5');
  });
  it('makes a spectator board read-only', () => {
    const wrapper = mount(GameBoard, { props: { arena: createSquareArena(3) } });
    expect(wrapper.findAll('.board-cell').every(cell => cell.attributes('disabled') !== undefined)).toBe(true);
  });
});
