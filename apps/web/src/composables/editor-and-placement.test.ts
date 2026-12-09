// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { nextTick, ref } from 'vue';
import { createRoomState, createSquareArena, type RoomState } from '@color-link/shared';
import { useArenaEditor } from './useArenaEditor';
import { usePlacement } from './usePlacement';
import { useProof } from './useProof';

function game(): RoomState {
  const state = createRoomState('room', 'ABCDEF', { id: 'p1', name: 'One', seat: 0, ready: true, eliminated: false });
  state.arena = createSquareArena(9); state.phase = 'playing'; state.currentPlayerId = 'p1';
  return state;
}

describe('arena editor', () => {
  it('starts with a 32×32 map and enforces paired inventory', () => {
    const editor = useArenaEditor(() => 2);
    expect(editor.arena.value.cells).toHaveLength(1024);
    editor.click({ x: 0, y: 0 }); editor.click({ x: 1, y: 0 }); editor.click({ x: 2, y: 0 });
    expect(editor.arena.value.pieces).toHaveLength(2);
    expect(editor.error.value).toContain('two pieces');
  });
  it('removes a starting node when its tile is cut out', () => {
    const editor = useArenaEditor(() => 2); editor.click({ x: 0, y: 0 }); editor.tool.value = 'shape'; editor.click({ x: 0, y: 0 });
    expect(editor.arena.value.pieces).toHaveLength(0);
    expect(editor.arena.value.cells.some(cell => cell.x === 0 && cell.y === 0)).toBe(false);
    editor.click({ x: 0, y: 0 });
    expect(editor.arena.value.cells).toHaveLength(1024);
  });
  it('permits small custom boards while validating the opening-cycle capacity', () => {
    const editor = useArenaEditor(() => 2); editor.resize(3);
    expect(editor.validate()).toBe(true);
    editor.arena.value.cells = [{ x: 0, y: 0 }, { x: 1, y: 0 }];
    expect(editor.validate()).toBe(false);
  });
});

describe('placement drafts', () => {
  it('places exactly one piece in the opening turn', () => {
    const placement = usePlacement(ref(game()));
    placement.click({ x: 0, y: 0 }); placement.click({ x: 1, y: 0 });
    expect(placement.draft.value).toHaveLength(1);
    expect(placement.validate()).toBe(true);
  });
  it('rejects a same-color second piece and permits a different color', () => {
    const state = game(); state.turnNumber = 1;
    const placement = usePlacement(ref(state)); placement.click({ x: 0, y: 0 }); placement.click({ x: 1, y: 0 });
    expect(placement.draft.value).toHaveLength(1);
    expect(placement.error.value).toContain('different color');
    placement.color.value = 'B'; placement.click({ x: 1, y: 0 });
    expect(placement.validate()).toBe(true);
  });
  it('clears stale draft pieces when a new turn arrives', async () => {
    const room = ref(game()); const placement = usePlacement(room); placement.click({ x: 0, y: 0 });
    room.value.turnNumber = 1; await nextTick();
    expect(placement.draft.value).toHaveLength(0);
  });
  it('validates map membership using shared rules at commit time', () => {
    const placement = usePlacement(ref(game())); placement.click({ x: 40, y: 40 });
    expect(placement.validate()).toBe(false);
  });
});

describe('proof drafts', () => {
  it('selects the first represented color when A is absent', () => {
    const state = game(); state.pieces = [{ x: 0, y: 0, color: 'Z' }];
    const proof = useProof(ref(state));
    expect(proof.color.value).toBe('Z');
    proof.click({ x: 0, y: 0 });
    expect(proof.draft.value.paths[0]?.color).toBe('Z');
  });
  it('requires paths to start at their selected color endpoint and continue orthogonally', () => {
    const state = game(); state.pieces = [{ x: 0, y: 0, color: 'A' }];
    const proof = useProof(ref(state)); proof.click({ x: 1, y: 0 });
    expect(proof.error.value).toContain('Start');
    proof.click({ x: 0, y: 0 }); proof.click({ x: 1, y: 1 });
    expect(proof.error.value).toContain('neighboring');
    expect(proof.draft.value.paths[0]?.cells).toHaveLength(1);
  });
  it('places a missing partner then validates a six-cell proof', () => {
    const state = game(); state.pieces = [{ x: 0, y: 0, color: 'A' }];
    const proof = useProof(ref(state)); proof.mode.value = 'partner'; proof.click({ x: 5, y: 0 }); proof.mode.value = 'path';
    for (let x = 0; x < 6; x++) proof.click({ x, y: 0 });
    expect(proof.validate()).toBe(true);
  });
});
