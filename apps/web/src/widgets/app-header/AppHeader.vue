<template>
  <header class="app-header" :class="{ 'app-header--menu-open': isMenuOpen }">
    <!-- Затемнение и шторка идут в разметке раньше полосы шапки, чтобы рисоваться под ней -->
    <div class="app-header__dim" aria-hidden="true" @click="closeMenu" />

    <nav id="app-header-menu" ref="menu" class="app-header__menu" :aria-label="t('header.menu')" :inert="!isMenuOpen">
      <div ref="groups" class="app-header__groups">
        <ul v-for="(group, index) in menuGroups" :key="index" class="app-header__list">
          <li v-for="item in group" :key="item.label">
            <component :is="item.to ? NuxtLink : 'a'" class="app-header__item" v-bind="linkProps(item)" @click="closeMenu">
              {{ item.label }}
            </component>
          </li>
        </ul>
        <LanguageSwitcher class="app-header__language" />
        <JoinByCodeBar v-if="isTeacherCabinet" in-menu class="app-header__menu-code" @resolved="closeMenu" />
      </div>

      <div class="app-header__auth">
        <button v-if="auth.isAuthenticated" class="app-header__logout" type="button" :disabled="auth.isLoggingOut" @click="requestLogout">{{ logoutLabel }}</button>
        <template v-else>
          <AppButton class="app-header__login" color="blue" :to="loginLink.to">{{ loginLink.label }}</AppButton>
          <component
            :is="registerLink.to ? NuxtLink : 'a'"
            class="app-header__register"
            v-bind="linkProps(registerLink)"
            @click="closeMenu"
          >
            {{ registerLink.label }}
          </component>
        </template>
        <p v-if="isMenuOpen && logoutFailed" class="app-header__logout-error" role="alert">{{ t('header.logoutFailed') }}</p>
      </div>
    </nav>

    <div class="app-header__bar">
      <div class="app-header__inner">
        <NuxtLink class="app-header__logo" :to="localePath('/')" @click="closeMenu">
          <AppLogo />
        </NuxtLink>

        <JoinByCodeBar inline />

        <nav class="app-header__nav" :aria-label="t('header.menu')">
          <component
            :is="item.to ? NuxtLink : 'a'"
            v-for="item in desktopNavLinks"
            :key="item.label"
            class="app-header__nav-link"
            v-bind="desktopLinkProps(item)"
            @click="closeDropdowns"
          >
            <span class="app-header__nav-label" :data-label="item.label">{{ item.label }}</span>
          </component>

          <details ref="helpMenu" class="app-header__dropdown" @toggle="onDropdownToggle">
            <summary class="app-header__nav-link app-header__dropdown-trigger">
              {{ t('header.help') }}
            </summary>
            <ul class="app-header__dropdown-menu">
              <li v-for="item in helpLinks" :key="item.label">
                <NuxtLink class="app-header__dropdown-item" :to="item.to" :aria-current-value="item.to?.includes('#') ? 'false' : 'page'" @click="closeDropdowns">
                  {{ item.label }}
                </NuxtLink>
              </li>
            </ul>
          </details>
        </nav>

        <div class="app-header__bar-right">
          <template v-if="auth.isAuthenticated">
            <NuxtLink class="app-header__cta app-header__cta--orange" :to="createActivityLink.to" @click="closeAll">
              {{ createActivityLink.label }}
            </NuxtLink>
            <LanguageSwitcher compact class="app-header__bar-language" />
            <button class="app-header__bar-logout" type="button" :disabled="auth.isLoggingOut" @click="requestLogout">{{ logoutLabel }}</button>
          </template>

          <template v-else>
            <LanguageSwitcher compact class="app-header__bar-language" />
            <component
              :is="registerLink.to ? NuxtLink : 'a'"
              class="app-header__bar-register"
              v-bind="desktopLinkProps(registerLink)"
              @click="closeAll"
            >
              {{ registerLink.label }}
            </component>
            <NuxtLink class="app-header__cta app-header__cta--blue" :to="loginLink.to" @click="closeAll">
              {{ loginLink.label }}
            </NuxtLink>
          </template>

          <button
            ref="burger"
            class="app-header__burger"
            :class="{ 'app-header__burger--open': isMenuOpen }"
            type="button"
            :aria-label="isMenuOpen ? t('header.closeMenu') : t('header.openMenu')"
            :aria-expanded="isMenuOpen"
            aria-controls="app-header-menu"
            @click="toggleMenu"
          >
            <span class="app-header__line app-header__line--blue" />
            <span class="app-header__line app-header__line--green" />
            <span class="app-header__line app-header__line--orange" />
          </button>
        </div>
      </div>
    </div>

    <p v-if="!isMenuOpen && logoutFailed" class="app-header__logout-error" role="alert">{{ t('header.logoutFailed') }}</p>
    <AppConfirmDialog
      v-if="isLogoutDialogOpen"
      v-model:open="isLogoutDialogOpen"
      :title="t('header.logout')"
      :text="t('header.logoutEditorWarning')"
      :confirm-label="t('header.logout')"
      :cancel-label="t('teacher.quizEditor.leaveDialog.cancel')"
      @confirm="logout"
    />
    <JoinByCodeBar v-if="!isTeacherCabinet" />
  </header>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useTemplateRef, watch } from 'vue'
import { NuxtLink } from '#components'
import { useHead, useI18n, useLocalePath, useRoute } from '#imports'
import { logout as signOut, useAuthStore } from '@/features/auth'
import { JoinByCodeBar } from '@/features/join-by-code'
import { LanguageSwitcher } from '@/features/language-switcher'
import { AppButton, AppConfirmDialog, AppLogo, SITE_LINKS, useSiteLink } from '@/shared'
import { stripLocalePrefix } from '@/shared/config'
import type { ResolvedSiteLink, SiteLink } from '@/shared'

const HELP_LINKS = [SITE_LINKS.howToStart, SITE_LINKS.faq, SITE_LINKS.help]
const DESKTOP_GUEST_NAV = [SITE_LINKS.library, SITE_LINKS.pricing]
// Тариф учителя — в меню кабинета: с ним пункты шапки не помещаются в одну строку
const DESKTOP_TEACHER_NAV = [SITE_LINKS.myActivities, SITE_LINKS.library]
const SITE_GROUPS: SiteLink[][] = [[SITE_LINKS.home, ...DESKTOP_GUEST_NAV], HELP_LINKS]
const TEACHER_GROUP: SiteLink[] = [SITE_LINKS.createActivity, SITE_LINKS.myActivities, SITE_LINKS.settings]
const DESKTOP_MEDIA = '(min-width: 1200px)'

// summary — кнопка переключателя языка (<details>)
const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), summary'

const isMenuOpen = ref(false)
const menu = useTemplateRef<HTMLElement>('menu')
const groups = useTemplateRef<HTMLElement>('groups')
const burger = useTemplateRef<HTMLButtonElement>('burger')
const helpMenu = useTemplateRef<HTMLDetailsElement>('helpMenu')
const route = useRoute()
const auth = useAuthStore()

const { t } = useI18n()
const localePath = useLocalePath()
const resolveLink = useSiteLink()

// Учителю в кабинете строка с кодом нужна редко: на телефоне она уходит в меню и не занимает экран
const isTeacherCabinet = computed(() => (auth.isAuthenticated || auth.isSessionEnded) && /^\/teacher(\/|$)/.test(stripLocalePrefix(route.path)))
useHead({ htmlAttrs: { class: { 'teacher-cabinet': isTeacherCabinet } } })

const menuGroups = computed(() =>
  (auth.isAuthenticated ? [TEACHER_GROUP, ...SITE_GROUPS] : SITE_GROUPS).map((group) => group.map(resolveLink)),
)
const desktopNavLinks = computed(() =>
  (auth.isAuthenticated ? DESKTOP_TEACHER_NAV : DESKTOP_GUEST_NAV).map(resolveLink),
)
const helpLinks = computed(() => HELP_LINKS.map(resolveLink))
const loginLink = computed(() => resolveLink(SITE_LINKS.login))
const registerLink = computed(() => resolveLink(SITE_LINKS.register))
const createActivityLink = computed(() => resolveLink(SITE_LINKS.createActivity))

function toggleMenu() {
  isMenuOpen.value = !isMenuOpen.value
}

function closeMenu() {
  isMenuOpen.value = false
}

function closeDropdowns() {
  helpMenu.value?.removeAttribute('open')
}

function closeAll() {
  closeMenu()
  closeDropdowns()
}

const logoutLabel = computed(() => auth.isLoggingOut ? t('header.loggingOut') : t('header.logout'))
const logoutFailed = ref(false)
const isLogoutDialogOpen = ref(false)

function requestLogout() {
  if (!route.meta.editor) return logout()
  isLogoutDialogOpen.value = true
}

async function logout() {
  if (auth.isLoggingOut) return
  logoutFailed.value = false
  if (!(await signOut())) {
    logoutFailed.value = true
    return
  }
  closeAll()
}

watch(() => auth.loginVersion, () => {
  logoutFailed.value = false
  isLogoutDialogOpen.value = false
})

function linkProps({ to, href }: ResolvedSiteLink) {
  if (!to) return { href }
  // Якорь на главной — не второй активный пункт «Главная».
  return to.includes('#')
    ? { to, ariaCurrentValue: 'false' as const }
    : { to, exactActiveClass: 'app-header__item--active' }
}

function desktopLinkProps({ to, href }: ResolvedSiteLink) {
  return to ? { to, exactActiveClass: 'app-header__nav-link--active' } : { href }
}

function onDropdownOutsideClick(event: MouseEvent) {
  const target = event.target as Node
  if (helpMenu.value?.contains(target)) return
  closeDropdowns()
}

function onDropdownKeydown(event: KeyboardEvent) {
  if (event.key !== 'Escape') return
  if (!helpMenu.value?.open) return
  closeDropdowns()
  helpMenu.value.querySelector<HTMLElement>('summary')?.focus()
}

function listenDropdownDismiss(isOpen: boolean) {
  if (isOpen) {
    document.addEventListener('pointerdown', onOutsidePointerDown)
    document.addEventListener('keydown', onDropdownKeydown)
  } else {
    document.removeEventListener('pointerdown', onOutsidePointerDown)
    document.removeEventListener('keydown', onDropdownKeydown)
  }
}

function onOutsidePointerDown(event: MouseEvent) {
  onDropdownOutsideClick(event)
}

function onDropdownToggle() {
  listenDropdownDismiss(Boolean(helpMenu.value?.open))
}

function lockPageScroll(isLocked: boolean) {
  document.documentElement.style.overflow = isLocked ? 'hidden' : ''
}

// Содержимое закрытого <details> скрыто через content-visibility: у ссылок есть размеры, но фокус они не принимают.
// checkVisibility это учитывает; без него (Safari до 17.4) — отдельная проверка закрытого <details>
function isRendered(element: HTMLElement): boolean {
  if (typeof element.checkVisibility === 'function') return element.checkVisibility()
  const details = element.closest('details')
  return details === null || details.open || element.tagName === 'SUMMARY'
}

// Пока шторка открыта, Tab ходит по кругу: бургер-крестик и элементы шторки.
// Переводим фокус сами: в разметке бургер стоит после шторки, и браузер увёл бы фокус на страницу
function trapFocus(event: KeyboardEvent) {
  if (!menu.value || !burger.value) return
  event.preventDefault()
  // Только отрисованные: ссылки языков внутри закрытого <details> не получают фокус, и Tab застрял бы на них
  const focusable = [burger.value, ...menu.value.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(isRendered)
  const current = focusable.indexOf(document.activeElement as HTMLElement)
  const step = event.shiftKey ? -1 : 1
  const next = (current + step + focusable.length) % focusable.length
  // Без preventScroll: на низком экране пункт может быть за краем прокрутки панели
  focusable[next]?.focus()
}

function onKeydown(event: KeyboardEvent) {
  if (isLogoutDialogOpen.value) return
  if (event.key === 'Escape') {
    closeMenu()
    return
  }
  if (event.key === 'Tab') trapFocus(event)
}

// Слушаем document: клик по пустому месту шторки уводит фокус на body, и до шапки клавиши бы не дошли
function listenKeydown(isListening: boolean) {
  if (isListening) document.addEventListener('keydown', onKeydown)
  else document.removeEventListener('keydown', onKeydown)
}

watch(isMenuOpen, async (isOpen) => {
  lockPageScroll(isOpen)
  listenKeydown(isOpen)
  await nextTick()
  if (isOpen) {
    // Иначе после прошлого открытия первый пункт остался бы за краем прокрутки
    if (groups.value) groups.value.scrollTop = 0
    // Без прокрутки: шапка липкая, а шторка в этот момент ещё выезжает — браузер прокрутил бы страницу к ней
    menu.value?.querySelector<HTMLElement>(FOCUSABLE)?.focus({ preventScroll: true })
    return
  }
  burger.value?.focus({ preventScroll: true })
})

watch(() => route.fullPath, closeAll)

let desktopMedia: MediaQueryList | null = null
function onDesktopMediaChange(event: MediaQueryListEvent) {
  if (event.matches && isMenuOpen.value) closeMenu()
}

onMounted(() => {
  desktopMedia = window.matchMedia(DESKTOP_MEDIA)
  desktopMedia.addEventListener('change', onDesktopMediaChange)
})

onBeforeUnmount(() => {
  desktopMedia?.removeEventListener('change', onDesktopMediaChange)
  lockPageScroll(false)
  listenKeydown(false)
  listenDropdownDismiss(false)
})
</script>

<style scoped lang="scss">
@use 'sass:math';
@use '@/assets/styles/breakpoints.module' as *;

$line-height: 4px;
$line-gap: 6px;
$line-step: $line-height + $line-gap;
$line-width: 28px;
$line-width-green: 18px;
$line-width-orange: 24px;

// Короткая полоска бургера: прижата влево, как раньше при обычной ширине
@function shortened-line($width) {
  @return translateX(($width - $line-width) * 0.5) scaleX(math.div($width, $line-width));
}

$menu-duration: 0.45s;
$menu-easing: cubic-bezier(0.4, 0, 0.2, 1);
$menu-divider: 1px solid rgb(var(--rgb-blue) / 0.13);

.app-header {
  --bar-height: var(--header-height);

  position: sticky;
  top: 0;
  z-index: var(--z-header);
}

.app-header__bar {
  position: relative;
  display: flex;
  align-items: center;
  min-height: var(--header-bar-height);
  padding: 6px var(--gutter);
  background: var(--color-white);

  @include tablet {
    border-bottom: 1px solid rgb(var(--rgb-blue) / 0.12);
  }

  @include desktop {
    padding-inline: 24px;
  }
}

.app-header__inner {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  width: 100%;
}

.app-header__nav {
  display: none;

  @include desktop {
    display: flex;
    align-items: center;
    gap: 4px;
  }
}

.app-header__nav-link {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-height: 40px;
  padding: 8px 9px;
  border-radius: var(--radius-s);
  color: var(--color-text);
  font-size: var(--text-s);
  font-weight: 500;
  line-height: 1.25;
  text-align: center;
  text-decoration: none;
  cursor: pointer;
  list-style: none;
  transition:
    background-color 0.2s ease,
    color 0.2s ease;

  &:hover {
    background: rgb(var(--rgb-blue) / 0.1);
  }

  &:active {
    background: rgb(var(--rgb-blue) / 0.18);
  }
}

.app-header__nav-link--active {
  background: rgb(var(--rgb-blue) / 0.1);
  color: var(--color-blue-dark);
  font-weight: 600;
}

.app-header__nav-label {
  display: inline-grid;
  place-items: center;

  &::after {
    content: attr(data-label);
    content: attr(data-label) / '';
    height: 0;
    overflow: hidden;
    font-weight: 600;
    visibility: hidden;
    pointer-events: none;
    user-select: none;
  }
}

.app-header__dropdown {
  position: relative;
}

.app-header__dropdown-trigger,
.app-header__account-trigger {
  &::-webkit-details-marker {
    display: none;
  }

  &::after {
    content: '';
    width: 7px;
    height: 7px;
    margin: 0 2px 3px 2px;
    border-right: 2px solid currentcolor;
    border-bottom: 2px solid currentcolor;
    transform: rotate(45deg);
    transition: transform 0.2s ease;
  }
}

.app-header__dropdown[open] {
  > .app-header__dropdown-trigger,
  > .app-header__account-trigger {
    background: rgb(var(--rgb-blue) / 0.12);

    &::after {
      margin-bottom: -2px;
      transform: rotate(225deg);
    }
  }
}

.app-header__dropdown-menu {
  position: absolute;
  top: calc(100% + 6px);
  left: 0;
  z-index: var(--z-language-menu);
  display: grid;
  gap: 2px;
  min-width: 210px;
  margin: 0;
  padding: 6px;
  border: 1px solid rgb(var(--rgb-blue) / 0.16);
  border-radius: var(--radius-m);
  background: var(--color-white);
  box-shadow: 0 12px 28px rgb(var(--rgb-night) / 0.16);
  list-style: none;
}

.app-header__dropdown-menu--end {
  right: 0;
  left: auto;
  min-width: 180px;
}

.app-header__dropdown-item {
  display: flex;
  align-items: center;
  width: 100%;
  min-height: 40px;
  padding: 8px 12px;
  border-radius: var(--radius-s);
  color: var(--color-text);
  font-size: var(--text-m);
  font-weight: 500;
  line-height: 1.25;
  text-decoration: none;
  transition: background-color 0.2s ease;

  &:hover {
    background: rgb(var(--rgb-blue) / 0.1);
  }

  &:active {
    background: rgb(var(--rgb-blue) / 0.18);
  }
}

.app-header__dropdown-button {
  border: 0;
  background: none;
  color: var(--color-blue-dark);
  font: inherit;
  font-size: var(--text-m);
  font-weight: 500;
  text-align: left;
  cursor: pointer;
}

.app-header__bar-right {
  display: flex;
  flex: none;
  align-items: center;
  gap: 6px;
}

.app-header__bar-language,
.app-header__cta {
  display: none;

  @include tablet {
    display: inline-flex;
  }
}

.app-header__bar-register,
.app-header__bar-logout {
  display: none;

  @include desktop {
    display: inline-flex;
  }
}

.app-header__bar-register {
  align-items: center;
  min-height: 40px;
  padding: 8px 8px;
  border-radius: var(--radius-s);
  color: var(--color-blue-dark);
  font-size: var(--text-s);
  font-weight: 600;
  white-space: nowrap;
  text-decoration: none;
  transition: background-color 0.2s ease;

  &:hover {
    background: rgb(var(--rgb-blue) / 0.08);
  }

  &:active {
    background: rgb(var(--rgb-blue) / 0.16);
  }
}

.app-header__cta {
  align-items: center;
  justify-content: center;
  height: 40px;
  padding: 0 14px;
  border-radius: var(--radius-pill);
  color: var(--color-white);
  font-size: var(--text-s);
  font-weight: 700;
  line-height: 1.2;
  white-space: nowrap;
  text-decoration: none;
  transition:
    transform 0.2s ease,
    box-shadow 0.2s ease,
    background-color 0.2s ease,
    border-color 0.2s ease;

  &:active {
    transform: scale(0.98);
  }
}

.app-header__cta--blue {
  background: var(--color-blue-action);

  @media (hover: hover) {
    &:hover {
      box-shadow: 0 0 0 3px rgb(var(--rgb-blue) / 0.3);
    }
  }
}

.app-header__cta--orange {
  border: 1px solid rgb(var(--rgb-orange) / 0.45);
  background: rgb(var(--rgb-orange) / 0.1);
  color: var(--color-text);

  @media (hover: hover) {
    &:hover {
      border-color: rgb(var(--rgb-orange) / 0.7);
      background: rgb(var(--rgb-orange) / 0.16);
    }
  }
}

.app-header__bar-logout {
  align-items: center;
  min-height: 40px;
  padding: 8px 10px;
  border: 0;
  border-radius: var(--radius-s);
  background: transparent;
  color: var(--color-blue-dark);
  font: inherit;
  font-size: var(--text-s);
  font-weight: 600;
  white-space: nowrap;
  cursor: pointer;
  transition: background-color 0.2s ease;

  @media (hover: hover) {
    &:hover {
      background: rgb(var(--rgb-blue) / 0.1);
    }
  }

  &:active {
    background: rgb(var(--rgb-blue) / 0.18);
  }
}

.app-header__dim {
  position: fixed;
  inset: 0;
  background: rgb(var(--rgb-night) / 0.45);
  opacity: 0;
  visibility: hidden;
  transition:
    opacity $menu-duration ease,
    visibility 0s $menu-duration;

  @include desktop {
    display: none;
  }
}

.app-header--menu-open .app-header__dim {
  opacity: 1;
  visibility: visible;
  transition: opacity $menu-duration ease;
}

.app-header__menu {
  position: fixed;
  top: var(--bar-height);
  right: 0;
  bottom: 0;
  display: flex;
  flex-direction: column;
  width: min(320px, 85%);
  overflow: hidden;
  border-radius: 0 0 0 var(--radius-xl);
  background: var(--color-white);
  box-shadow: -18px 0 34px rgb(var(--rgb-night) / 0.22);
  transform: translateX(100%);
  visibility: hidden;
  will-change: transform;
  transition:
    transform $menu-duration $menu-easing,
    visibility 0s $menu-duration;

  @include desktop {
    display: none;
  }
}

.app-header--menu-open .app-header__menu {
  transform: translateX(0);
  visibility: visible;
  transition: transform $menu-duration $menu-easing;
}

// Прокручиваются только разделы: «Войти» на низком экране всегда на виду
.app-header__groups {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 12px;
  min-height: 0;
  padding: 16px;
  overflow-y: auto;
  overscroll-behavior: contain;
}

.app-header__list {
  display: flex;
  flex-direction: column;
  gap: 2px;
  margin: 0;
  padding: 0;
  list-style: none;

  // Линия на всю ширину панели, как над «Войти»
  & + & {
    margin-inline: -16px;
    padding: 12px 16px 0;
    border-top: $menu-divider;
  }
}

.app-header__language {
  margin-inline: -16px;
  padding: 12px 28px 0;
  border-top: $menu-divider;
  color: var(--color-text);

  // Панель прокручивается: меню, открытое вверх, обрезалось её верхней границей.
  // В шапке раскрываем список вниз, поверх следующих пунктов панели.
  :deep(.language-switcher__menu) {
    top: calc(100% + 6px);
    bottom: auto;
  }
}

.app-header__groups .app-header__menu-code {
  flex: none;
  margin-inline: -16px;
  padding: 12px 28px 0;
  border-top: $menu-divider;
}

.app-header__item {
  display: flex;
  align-items: center;
  gap: 12px;
  min-height: 46px;
  padding: 8px 12px;
  border-radius: var(--radius-m);
  color: var(--color-text);
  font-weight: 500;
  line-height: 1.25;
  text-decoration: none;
  transition: background-color 0.2s ease;

  &:hover {
    background: rgb(var(--rgb-blue) / 0.13);
  }

  &:active {
    background: rgb(var(--rgb-blue) / 0.2);
  }

  &::before {
    content: '';
    flex: none;
    width: 10px;
    height: 10px;
    border-radius: 50%;
    background: var(--color-blue);
  }
}

li:nth-child(3n + 2) > .app-header__item::before {
  background: var(--color-green);
}

li:nth-child(3n + 3) > .app-header__item::before {
  background: var(--color-orange);
}

.app-header__item--active {
  background: rgb(var(--rgb-blue) / 0.13);
  box-shadow: inset 0 0 0 2px var(--color-blue);
}

.app-header__auth {
  display: flex;
  flex: none;
  flex-direction: column;
  gap: 4px;
  padding: 12px 16px 10px;
  border-top: $menu-divider;
}

.app-header__logout-error {
  margin: 0;
  padding: 8px 12px;
  background: var(--color-white);
  color: var(--color-text);
  font-weight: 600;
  text-align: center;
}

// Селектор сильнее: ширина самой кнопки задана в AppButton, а порядок scoped-стилей не гарантирован
.app-header__menu .app-header__login {
  width: 100%;
}

.app-header__register,
.app-header__logout {
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 44px;
  border-radius: var(--radius-m);
  color: var(--color-blue-dark);
  font-weight: 500;
  text-decoration: none;
  transition: background-color 0.2s ease;

  &:hover {
    background: rgb(var(--rgb-blue) / 0.065);
  }

  &:active {
    background: rgb(var(--rgb-blue) / 0.13);
  }
}

.app-header__logout {
  width: 100%;
  border: 0;
  background: none;
  font: inherit;
  font-weight: 500;
  cursor: pointer;
}

.app-header__logo {
  display: flex;
  flex: none;
  align-items: center;
  // Не меньше 120px: иначе глаза робо-«a» меньше 2px и моргание с улыбкой не читаются
  width: 120px;
  min-height: 44px;

  @include tablet {
    width: 136px;
  }
}

.app-header__burger {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  justify-content: center;
  gap: $line-gap;
  width: 44px;
  // Компенсирует padding: полоски заканчиваются в 20px от края экрана, как лого начинается слева
  margin-right: -8px;
  height: 44px;
  padding: 0 8px;
  border: 0;
  border-radius: var(--radius-s);
  background: none;
  cursor: pointer;
  -webkit-tap-highlight-color: transparent;
  transition: background-color 0.2s ease;

  // На телефоне :hover залипает после тапа, и подложка осталась бы после закрытия меню
  @media (hover: hover) {
    &:hover {
      background: rgb(var(--rgb-blue) / 0.1);
    }
  }

  &:active {
    background: rgb(var(--rgb-blue) / 0.2);
  }

  @include desktop {
    display: none;
  }
}

.app-header__line {
  width: $line-width;
  height: $line-height;
  border-radius: $line-height;
  transition:
    transform 0.25s ease,
    opacity 0.2s ease;
}

.app-header__line--blue {
  background: var(--color-blue);
}

.app-header__line--green {
  background: var(--color-green);
  transform: shortened-line($line-width-green);
}

.app-header__line--orange {
  background: var(--color-orange);
  transform: shortened-line($line-width-orange);
}

.app-header__burger--open .app-header__line--blue {
  transform: translateY($line-step) rotate(45deg);
}

.app-header__burger--open .app-header__line--green {
  opacity: 0;
}

.app-header__burger--open .app-header__line--orange {
  transform: translateY(-$line-step) rotate(-45deg);
}

@media (prefers-reduced-motion: reduce) {
  .app-header__item,
  .app-header__register,
  .app-header__burger,
  .app-header__line,
  .app-header__dim,
  .app-header__menu {
    transition: none !important;
  }
}
</style>
