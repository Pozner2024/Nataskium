import { mountSuspended } from '@nuxt/test-utils/runtime'
import { describe, expect, it } from 'vitest'
import { TeacherSidebar } from '@/widgets/teacher-sidebar'

describe('TeacherSidebar', () => {
  it('сохраняет маршруты кабинета и все ссылки поддержки', async () => {
    const wrapper = await mountSuspended(TeacherSidebar, { route: '/fr' })

    try {
      expect(wrapper.findAll('nav a').map(link => link.attributes('href'))).toEqual([
        '/fr/teacher',
        '/fr/teacher/plan',
        '/fr/teacher/settings',
        '/fr/faq',
        '/fr/help',
        'mailto:hello@nataskium.com',
      ])
      expect(wrapper.findAll('.teacher-sidebar__support-link').map(link => link.text())).toEqual([
        'FAQ',
        'Centre d’aide',
        'Contacter le support',
      ])
    } finally {
      wrapper.unmount()
    }
  })
})
