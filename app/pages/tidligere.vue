<template>
  <div>
    <h1 class="page-heading">Tidligere film-visninger</h1>
    <div v-if="pending" class="arr-loading">
      <ProgressSpinner />
    </div>
    <div v-else-if="error" class="arr-notfound">
      Kunne ikke hente de tidligere film.
      <button type="button" class="retry-button" @click="load">Prøv igen</button>
    </div>
    <ul v-else class="film-grid">
      <li v-for="group in filmGroups" :key="group.ainfo_nr ?? group.arr_nr">
        <FilmCard :group="group" />
      </li>
    </ul>
  </div>
</template>

<script setup lang="ts">
// Like the homepage, but with the films that are no longer showing, latest first
import ProgressSpinner from 'primevue/progressspinner'
import { pastFilmGroups, type FilmGroup } from '~/composables/useFilmGroups'
import { checkForAppUpdate } from '~/utils/serviceWorker'

const { loadAllFilms } = useBiofilm()
const max = Number(useRuntimeConfig().public.antalGamleFilm)

const filmGroups = ref<FilmGroup[]>([])
const pending = ref(true)
const error = ref(false)

async function load () {
  pending.value = true
  error.value = false
  try {
    filmGroups.value = pastFilmGroups(await loadAllFilms(), max)
  } catch {
    error.value = true
    checkForAppUpdate() // stale installed app? see utils/serviceWorker.ts
  } finally {
    pending.value = false
  }
}

onMounted(load)
</script>
