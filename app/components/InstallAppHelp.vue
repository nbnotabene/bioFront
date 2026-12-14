<template>
  <!-- "Hent Svaneke Bio som app": an "Installér" button where the browser offers installing, else how to do it by hand -->
  <div class="install-help-backdrop" @click.self="emit('close')">
    <div class="install-help" role="dialog" aria-modal="true" aria-labelledby="install-help-title">
      <button type="button" class="install-help-close" aria-label="Luk" @click="emit('close')">&times;</button>
      <h2 id="install-help-title">Hent Svaneke Bio som app</h2>

      <template v-if="canPrompt">
        <p>Få Svaneke Bio som app på din {{ platform === 'desktop' ? 'computer' : 'telefon' }}:
          programmet åbner med ét tryk, også uden at gå via browseren.</p>
        <button type="button" class="install-help-ok install-help-install" @click="emit('install')">
          <i class="material-icons" aria-hidden="true">install_mobile</i> Installér
        </button>
      </template>

      <template v-else-if="platform === 'ios'">
        <p>På iPhone og iPad lægger du Svaneke Bio på hjemmeskærmen sådan her:</p>
        <ol>
          <li>
            Tryk på <b>Del</b>-knappen
            <i class="material-icons" aria-hidden="true">ios_share</i>
            (nederst i Safari på iPhone, øverst på iPad).
          </li>
          <li>
            Rul ned og vælg <b>Føj til hjemmeskærm</b>
            <i class="material-icons" aria-hidden="true">add_box</i>.
          </li>
          <li>Tryk på <b>Tilføj</b>.</li>
        </ol>
        <p class="install-help-muted">Så ligger Svaneke Bio på hjemmeskærmen og åbner som en app.</p>
      </template>

      <template v-else-if="platform === 'android'">
        <p>Åbn browserens menu <i class="material-icons" aria-hidden="true">more_vert</i>
          og vælg <b>Installer app</b> eller <b>Føj til startskærm</b>.</p>
        <p class="install-help-muted">Så ligger Svaneke Bio blandt dine apps og åbner som en app.</p>
      </template>

      <template v-else>
        <ul>
          <li><b>Chrome og Edge:</b> klik på installér-ikonet
            <i class="material-icons" aria-hidden="true">install_desktop</i>
            i adressefeltet, eller åbn menuen og vælg <b>Installer Svaneke Bio</b>.</li>
          <li><b>Safari på Mac:</b> vælg <b>Arkiv</b> → <b>Føj til Dock</b>.</li>
          <li><b>Firefox:</b> kan ikke installere hjemmesider som app. Brug Chrome, Edge eller Safari.</li>
        </ul>
      </template>

      <button v-if="!canPrompt" type="button" class="install-help-ok" @click="emit('close')">OK</button>
    </div>
  </div>
</template>

<script setup lang="ts">
import type { InstallPlatform } from '~/composables/useInstallApp'

// canPrompt: the browser has offered installing, so its install dialog is one click away
defineProps<{ platform: InstallPlatform, canPrompt?: boolean }>()
const emit = defineEmits<{ close: [], install: [] }>()

function onKeydown (e: KeyboardEvent) {
  if (e.key === 'Escape') emit('close')
}

onMounted(() => document.addEventListener('keydown', onKeydown))
onUnmounted(() => document.removeEventListener('keydown', onKeydown))
</script>

<style scoped>
.install-help-backdrop {
  position: fixed;
  inset: 0;
  z-index: 1200;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 1rem;
  background: rgba(0, 0, 0, 0.8);
}

.install-help {
  position: relative;
  width: 100%;
  max-width: 28rem;
  padding: 1.5rem;
  border-radius: 8px;
  background: #fff;
  color: #111;
  line-height: 1.5;
}

.install-help h2 {
  margin: 0 2rem 1rem 0;
  font-size: 1.3rem;
  font-weight: bold;
}

.install-help ol,
.install-help ul {
  margin: 0.5rem 0 1rem 1.25rem;
}

.install-help ol { list-style: decimal; }
.install-help ul { list-style: disc; }

.install-help li { margin-bottom: 0.5rem; }

.install-help .material-icons {
  font-size: 1.25em;
  vertical-align: -0.25em;
  color: #f08c00;
}

.install-help-muted { color: #555; }

.install-help-close {
  position: absolute;
  top: 0.5rem;
  right: 0.75rem;
  font-size: 2rem;
  line-height: 1;
  background: none;
  border: 0;
  cursor: pointer;
  color: #555;
}

.install-help-install .material-icons {
  color: #000;
}

.install-help-ok {
  display: block;
  margin-left: auto;
  padding: 0.4rem 1.5rem;
  border: 0;
  border-radius: 4px;
  background: #f08c00;
  color: #000;
  font-weight: bold;
  cursor: pointer;
}
</style>
