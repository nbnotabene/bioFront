import { mount } from '@vue/test-utils'
import { describe, it, expect } from 'vitest'
import ForomtaleDialog from '../ForomtaleDialog.vue'

describe('ForomtaleDialog', () => {
  it('shows the review and closes on the button, Escape and a click outside', async () => {
    const wrapper = mount(ForomtaleDialog, { props: { title: 'Over stregen', html: '<p>Min tekst</p>' } })
    expect(wrapper.get('h2').text()).toBe('Foromtale: Over stregen')
    expect(wrapper.get('.foromtale-text p').text()).toBe('Min tekst')
    expect(document.body.style.overflow).toBe('hidden')

    await wrapper.get('.foromtale-text').trigger('click')
    expect(wrapper.emitted('close')).toBeUndefined()
    await wrapper.get('.foromtale-close').trigger('click')
    await wrapper.get('.foromtale-backdrop').trigger('click')
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    expect(wrapper.emitted('close')).toHaveLength(3)

    wrapper.unmount()
    expect(document.body.style.overflow).toBe('')
  })
})
