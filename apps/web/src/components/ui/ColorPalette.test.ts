// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { mount } from '@vue/test-utils';
import ColorPalette from './ColorPalette.vue';

describe('ColorPalette', () => {
  it('offers 26 unlabeled chips with accessible color names', async () => {
    const wrapper = mount(ColorPalette, { props: { modelValue: 'A' } });
    expect(wrapper.findAll('button')).toHaveLength(26);
    await wrapper.get('[data-testid="color-Z"]').trigger('click');
    expect(wrapper.emitted('update:modelValue')).toEqual([['Z']]);
    expect(wrapper.get('[data-testid="color-A"]').attributes('aria-pressed')).toBe('true');
    expect(wrapper.get('[data-testid="color-A"]').text()).toBe('');
    expect(wrapper.get('[data-testid="color-A"]').attributes('aria-label')).toBe('Color A');
  });
  it('prevents selection once both pieces are on the board', async () => {
    const wrapper = mount(ColorPalette, { props: { modelValue: 'A', counts: { B: 2 } } });
    await wrapper.get('[data-testid="color-B"]').trigger('click');
    expect(wrapper.emitted('update:modelValue')).toBeUndefined();
    expect(wrapper.get('[data-testid="color-B"]').attributes('disabled')).toBeDefined();
    expect(wrapper.get('[data-testid="color-C"]').attributes('disabled')).toBeUndefined();
  });
  it('offers only represented colors for proof drawing and keeps pairs selectable', async () => {
    const wrapper = mount(ColorPalette, { props: { modelValue: 'B', ids: ['B', 'Z'] } });
    expect(wrapper.findAll('button')).toHaveLength(2);
    expect(wrapper.find('[data-testid="color-A"]').exists()).toBe(false);
    await wrapper.get('[data-testid="color-Z"]').trigger('click');
    expect(wrapper.emitted('update:modelValue')).toEqual([['Z']]);
    expect(wrapper.get('[data-testid="color-B"]').attributes('disabled')).toBeUndefined();
  });
});
