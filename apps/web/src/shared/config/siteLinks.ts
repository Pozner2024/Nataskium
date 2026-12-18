import { LIBRARY_PAGE_PATHS } from '@nataskium/shared/routes'
import { AUTH_PATHS } from './authPaths'
import { TEACHER_PATHS } from './teacherPaths'
import type { SiteLink } from './types'

export const SITE_LINKS = {
  home: { labelKey: 'nav.home', to: '/' },
  login: { labelKey: 'nav.login', to: AUTH_PATHS.login },
  register: { labelKey: 'nav.register', to: AUTH_PATHS.register },
  library: { labelKey: 'nav.library', to: LIBRARY_PAGE_PATHS.root },
  pricing: { labelKey: 'nav.pricing', to: '/pricing' },
  faq: { labelKey: 'nav.faq', to: '/faq' },
  help: { labelKey: 'nav.help', to: '/help' },
  author: { labelKey: 'footer.author', to: '/author' },
  privacy: { labelKey: 'footer.privacy', to: '/privacy' },
  refund: { labelKey: 'footer.refund', to: '/refund' },
  howToStart: { labelKey: 'home.howToStart.title', to: '/#how-to-start-title' },
  createActivity: { labelKey: 'nav.createActivity', to: TEACHER_PATHS.create },
  myActivities: { labelKey: 'nav.myActivities', to: TEACHER_PATHS.activities },
  settings: { labelKey: 'nav.settings', to: TEACHER_PATHS.settings },
} satisfies Record<string, SiteLink>
