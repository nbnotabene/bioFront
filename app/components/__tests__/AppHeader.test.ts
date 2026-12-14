import { mount, flushPromises } from '@vue/test-utils'
import { describe, it, expect, beforeEach } from 'vitest'
import AppHeader from '../AppHeader.vue'
import { resetInstallApp, useInstallApp } from '~/composables/useInstallApp'

describe('AppHeader: "Hent Svaneke Bio som app"', () => {
  beforeEach(() => resetInstallApp())

  it('shows how to install by hand when the browser has no install dialog', async () => {
    const wrapper = mount(AppHeader)
    await wrapper.vm.$nextTick()
    expect(wrapper.find('.install-help').exists()).toBe(false)
    await wrapper.find('#install-app').trigger('click')
    await flushPromises()
    expect(wrapper.find('.install-help').exists()).toBe(true)
    await wrapper.find('.install-help-ok').trigger('click')
    expect(wrapper.find('.install-help').exists()).toBe(false)
  })

  it('is not in the menu of the installed app', async () => {
    useInstallApp().installed.value = true
    const wrapper = mount(AppHeader)
    await wrapper.vm.$nextTick()
    expect(wrapper.find('#install-app').exists()).toBe(false)
  })
})
