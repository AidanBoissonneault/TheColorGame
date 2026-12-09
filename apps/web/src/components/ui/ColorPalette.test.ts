// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { mount } from '@vue/test-utils';
import ColorPalette from './ColorPalette.vue';

describe('ColorPalette', () => {
  it('offers the 26 predefined color IDs with text labels', async () => {
    const wrapper = mount(ColorPalette, { props: { modelValue: 'A' } });
    expect(wrapper.findAll('button')).toHaveLength(26);
    await wrapper.get('[data-testid="color-Z"]').trigger('click');
    expect(wrapper.emitted('update:modelValue')).toEqual([['Z']]);
    expect(wrapper.get('[data-testid="color-A"]').attributes('aria-pressed')).toBe('true');
  });
  it('prevents selection once both pieces are on the board', async () => {
    const wrapper = mount(ColorPalette, { props: { modelValue: 'A', counts: { B: 2 } } });
    await wrapper.get('[data-testid="color-B"]').trigger('click');
    expect(wrapper.emitted('update:modelValue')).toBeUndefined();
    expect(wrapper.get('[data-testid="color-B"]').attributes('disabled')).toBeDefined();
    expect(wrapper.get('[data-testid="color-C"]').attributes('disabled')).toBeUndefined();
  });
});
