import { mount } from '@vue/test-utils'
import { describe, it, expect } from 'vitest'
import InstallAppHelp from '../InstallAppHelp.vue'

describe('InstallAppHelp', () => {
  it('tells iPhone and iPad users to use Share, then Add to Home Screen', () => {
    const text = mount(InstallAppHelp, { props: { platform: 'ios' } }).text()
    expect(text).toContain('Del')
    expect(text).toContain('Føj til hjemmeskærm')
  })

  it('tells Android users to use the browser menu', () => {
    expect(mount(InstallAppHelp, { props: { platform: 'android' } }).text()).toContain('Installer app')
  })

  it('covers Chrome/Edge, Safari and Firefox on a computer', () => {
    const text = mount(InstallAppHelp, { props: { platform: 'desktop' } }).text()
    expect(text).toContain('Chrome og Edge')
    expect(text).toContain('Føj til Dock')
    expect(text).toContain('Firefox')
  })

  it('offers an "Installér" button instead when the browser has offered installing', async () => {
    const wrapper = mount(InstallAppHelp, { props: { platform: 'ios', canPrompt: true } })
    expect(wrapper.text()).not.toContain('Føj til hjemmeskærm')
    await wrapper.find('.install-help-install').trigger('click')
    expect(wrapper.emitted('install')).toHaveLength(1)
  })

  it('closes on OK, the backdrop and Escape', async () => {
    const wrapper = mount(InstallAppHelp, { props: { platform: 'ios' }, attachTo: document.body })
    await wrapper.find('.install-help-ok').trigger('click')
    await wrapper.find('.install-help-backdrop').trigger('click')
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    expect(wrapper.emitted('close')).toHaveLength(3)
    wrapper.unmount()
  })
})
