<template>
  <header>
    <div id="myNav" class="overlay" :style="{ width: navOpen ? '100%' : '0%' }">
      <a href="javascript:void(0)" class="closebtn" @click="closeNav">&times;</a>
      <div class="overlay-content">
        <NuxtLink to="/" @click="closeNav">Svaneke Bio - Film oversigt</NuxtLink>
        <NuxtLink to="/pages/nyt" @click="closeNav">Svaneke Bio - <b>Sidste nyt - sidste nyt!</b></NuxtLink>
        <NuxtLink to="/pages/omBio" @click="closeNav">Om Svaneke Bio</NuxtLink>
        <NuxtLink to="/nyhedsbrev" @click="closeNav">Tilmeld dig Bio-nyheder</NuxtLink>
        <a v-if="showInstall" href="#" id="install-app" @click.prevent="installApp">
          <span>
            Hent Svaneke Bio som app
            <i class="material-icons" style="font-size:38px;vertical-align:bottom" aria-hidden="true">install_mobile</i>
          </span>
        </a>
        <NuxtLink to="/pages/medlem" @click="closeNav">
          <span>
            Bliv medlem og få fordele!
            <img width="38" height="38" style="vertical-align:bottom" title="Bliv medlem"
              src="/img/megafon.png" class="infologos" />
          </span>
        </NuxtLink>
        <a target="_new" href="https://www.kultunaut.dk">
          <span>
            Kultunaut
            <img width="38" height="38" style="vertical-align:bottom" title="Kultunaut Local"
              src="/img/kultunaut.png" class="infologos" />
            (Arrangements-database)
          </span>
        </a>
        <a target="_new" href="https://www.facebook.com/Svaneke-Bio-1965202630369128/">
          <span>
            Facebook
            <img width="38" height="38" style="vertical-align:bottom" alt="Svaneke Bio på Facebook"
              src="/img/facebook.png" class="infologos" />
          </span>
        </a>
      </div>
    </div>
    <nav class="top-nav">
      <div class="sub left" id="biologo">
        <NuxtLink to="/">
          <img src="/img/biologo.png" alt="Svaneke Bio Logo" title="Svaneke Bio Logo" />
        </NuxtLink>
      </div>
      <div class="sub center" id="navmiddle"></div>
      <div class="sub right" id="navright">
        <i style="font-size:30px;cursor:pointer;vertical-align:bottom;" title="Bio Menu"
          @click="openNav" class="material-icons">menu</i>
      </div>
    </nav>
    <InstallAppHelp v-if="installHelpOpen" :platform="platform" :can-prompt="canPrompt"
      @install="installFromHelp" @close="installHelpOpen = false" />
  </header>
</template>

<script setup lang="ts">
import { useInstallApp } from '~/composables/useInstallApp'
import InstallAppHelp from '~/components/InstallAppHelp.vue'

const navOpen = ref(false)

// "Hent som app": the browser's own install dialog where there is one, else how to do it by hand.
// Shown only after mount (the page is prerendered, and only the browser knows), and only where it
// can do something (canInstall): not in the installed app, nor on a computer whose browser can't
// install it (Firefox) or doesn't offer it (Chrome/Edge with the app installed already).
const { canPrompt, canInstall, platform, promptInstall } = useInstallApp()
const mounted = ref(false)
const showInstall = computed(() => mounted.value && canInstall.value)
const installHelpOpen = ref(false)

async function installApp () {
  closeNav()
  if (!(await promptInstall())) installHelpOpen.value = true
}

// The help box's "Installér" button (a click, which the browser's install dialog needs)
async function installFromHelp () {
  installHelpOpen.value = false
  if (!(await promptInstall())) installHelpOpen.value = true
}

// A link to any page with ?install (e.g. https://svanekebio.dk/?install, for newsletters and
// Facebook) opens the help box at once: browsers open their install dialog only on a click, so
// the box offers an "Installér" button where the browser has offered installing, else how-to.
// The parameter is dropped from the address, so a reload or a shared link doesn't reopen it.
// Checked once the app is ready: while a prerendered page hydrates, Nuxt briefly sets the address
// to the bare path, so neither the route nor the address has the query when this mounts.
const router = useRouter()

// On a computer the browser may offer installing only after that, so the box waits for it (and
// stays shut where the browser never offers it).
const installFromLink = ref(false)

function openInstallFromLink () {
  const route = router.currentRoute.value
  if (!('install' in route.query)) return
  const { install, ...query } = route.query
  router.replace({ path: route.path, query, hash: route.hash })
  installFromLink.value = true
}

watch([installFromLink, canInstall], ([fromLink, can]) => {
  if (fromLink && can) {
    installFromLink.value = false
    installHelpOpen.value = true
  }
})

function openNav () { navOpen.value = true }
function closeNav () { navOpen.value = false }

function onKeydown (e: KeyboardEvent) {
  if (e.key === 'Escape') closeNav()
}

onMounted(() => {
  mounted.value = true
  onNuxtReady(openInstallFromLink)
  document.addEventListener('keydown', onKeydown)
})
onUnmounted(() => document.removeEventListener('keydown', onKeydown))
</script>
