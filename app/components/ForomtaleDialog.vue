<template>
  <!-- The cinema's own review of a film, opened by "Læs foromtalen" on the film page -->
  <div class="foromtale-backdrop" @click.self="emit('close')">
    <div class="foromtale" role="dialog" aria-modal="true" aria-labelledby="foromtale-title">
      <button ref="closeButton" type="button" class="foromtale-close" aria-label="Luk" @click="emit('close')">&times;</button>
      <h2 id="foromtale-title">Foromtale: {{ title }}</h2>
      <!-- eslint-disable-next-line vue/no-v-html -- written by the blog's editors, like the info pages -->
      <div class="foromtale-text" tabindex="0" v-html="html"></div>
    </div>
  </div>
</template>

<script setup lang="ts">
defineProps<{ title: string, html: string }>()
const emit = defineEmits<{ close: [] }>()

const closeButton = ref<HTMLButtonElement | null>(null)
let opener: HTMLElement | null = null
let bodyOverflow = ''

function onKeydown (e: KeyboardEvent) {
  if (e.key === 'Escape') emit('close')
}

onMounted(() => {
  opener = document.activeElement as HTMLElement | null
  closeButton.value?.focus()
  bodyOverflow = document.body.style.overflow
  document.body.style.overflow = 'hidden' // the text scrolls, not the page behind it
  document.addEventListener('keydown', onKeydown)
})
onUnmounted(() => {
  document.removeEventListener('keydown', onKeydown)
  document.body.style.overflow = bodyOverflow
  opener?.focus?.()
})
</script>

<style scoped>
.foromtale-backdrop {
  position: fixed;
  inset: 0;
  z-index: 1200;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 1rem;
  background: rgba(0, 0, 0, 0.8);
}

.foromtale {
  position: relative;
  display: flex;
  flex-direction: column;
  width: 100%;
  max-width: 42rem;
  max-height: 100%;
  padding: 1.5rem;
  border-radius: 8px;
  background: #fff;
  color: #111;
  line-height: 1.6;
}

.foromtale h2 {
  margin: 0 2rem 1rem 0;
  font-size: 1.3rem;
  font-weight: bold;
}

.foromtale-text {
  overflow-y: auto;
  overflow-wrap: break-word;
}

.foromtale-text :deep(p),
.foromtale-text :deep(ul),
.foromtale-text :deep(ol),
.foromtale-text :deep(blockquote) { margin: 0 0 1rem; }

.foromtale-text :deep(ul) { list-style: disc; padding-left: 1.25rem; }
.foromtale-text :deep(ol) { list-style: decimal; padding-left: 1.25rem; }
.foromtale-text :deep(blockquote) { padding-left: 1rem; border-left: 3px solid #f08c00; }
.foromtale-text :deep(img) { max-width: 100%; height: auto; }
/* a small gap between a picture and the text beside it (align="right"/"left" floats it) */
.foromtale-text :deep(img[align="right"]) { margin: 0.25rem 0 0.5rem 1rem; }
.foromtale-text :deep(img[align="left"]) { margin: 0.25rem 1rem 0.5rem 0; }
.foromtale-text :deep(a) { color: #a85f00; text-decoration: underline; }

.foromtale-close {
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
</style>
