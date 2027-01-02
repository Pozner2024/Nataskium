<template>
  <div class="footer-nav">
    <nav v-for="group in GROUPS" :key="group.title" class="footer-nav__group" :aria-labelledby="`footer-nav-${group.id}`">
      <h2 :id="`footer-nav-${group.id}`" class="footer-nav__title">{{ group.title }}</h2>
      <ul class="footer-nav__list">
        <li v-for="item in group.items" :key="item.label" class="footer-nav__item">
          <NuxtLink
            v-if="item.to"
            class="footer-nav__link"
            :to="item.to"
            :aria-current-value="item.to.includes('#') ? 'false' : 'page'"
          >{{ item.label }}</NuxtLink>
          <a v-else class="footer-nav__link" :href="item.href">{{ item.label }}</a>
        </li>
      </ul>
    </nav>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n, useLocalePath } from '#imports'
import { APPROVED_LEGAL_DOCUMENTS, SITE_LINKS, useCurrentLocale, useSiteLink } from '@/shared'
import type { ResolvedSiteLink } from '@/shared'

interface FooterGroup {
  id: string
  title: string
  items: ResolvedSiteLink[]
}

const CONTACT_EMAIL = 'hello@nataskium.com'
const { t } = useI18n()
const resolveLink = useSiteLink()
const locale = useCurrentLocale()
const localePath = useLocalePath()
const termsLinks = computed<ResolvedSiteLink[]>(() => {
  const documents = APPROVED_LEGAL_DOCUMENTS?.[locale.value]
  if (!documents) return []
  return [{ label: documents.terms.title, to: localePath('/terms') }]
})

const GROUPS = computed<FooterGroup[]>(() => [
  {
    id: 'navigation',
    title: t('footer.navigation'),
    items: [SITE_LINKS.home, SITE_LINKS.library, SITE_LINKS.pricing, SITE_LINKS.login, SITE_LINKS.register].map(resolveLink),
  },
  {
    id: 'support',
    title: t('footer.support'),
    items: [
      ...[SITE_LINKS.howToStart, SITE_LINKS.faq, SITE_LINKS.help].map(resolveLink),
      { label: t('footer.contact', { email: CONTACT_EMAIL }), href: `mailto:${CONTACT_EMAIL}` },
    ],
  },
  {
    id: 'about',
    title: t('footer.about'),
    items: [resolveLink(SITE_LINKS.author), ...termsLinks.value, resolveLink(SITE_LINKS.privacy), resolveLink(SITE_LINKS.refund)],
  },
])
</script>

<style scoped lang="scss">
@use '@/assets/styles/breakpoints.module' as *;

.footer-nav {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 24px;

  @include tablet {
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 32px;
  }

  @include desktop {
    gap: 48px;
  }
}

.footer-nav__group:last-child {
  grid-column: 1 / -1;

  @include tablet {
    grid-column: auto;
  }
}

.footer-nav__title {
  margin: 0 0 8px;
  color: var(--color-white);
  font-family: var(--font-display);
  font-size: var(--text-s);
  font-weight: 700;

  @include tablet {
    margin-bottom: 12px;
    font-size: var(--text-m);
  }
}

.footer-nav__list {
  margin: 0;
  padding: 0;
  list-style: none;
}

.footer-nav__link {
  display: flex;
  align-items: center;
  min-height: 32px;
  padding-block: 0;
  color: var(--color-night-text);
  font-size: var(--text-s);
  line-height: 1.3;
  overflow-wrap: anywhere;
  border-radius: 4px;
  text-decoration: none;

  @include tablet {
    min-height: 36px;
    font-size: var(--text-m);
  }

  &:hover {
    color: var(--color-white);
  }

  &:active {
    color: var(--color-blue-light);
  }
}
</style>
