<template>
  <!-- Штрихкод Code 128 (jsbarcode). Неподходящее значение — ничего не рисуем -->
  <svg v-show="ok" ref="svgEl" class="barcode-svg" role="img" :aria-label="`Штрихкод ${value}`" />
</template>

<script setup>
import { nextTick, onMounted, ref, watch } from 'vue'
import JsBarcode from 'jsbarcode'

const props = defineProps({
  value: { type: String, default: '' },
  height: { type: Number, default: 48 },
  width: { type: Number, default: 1.6 },
  showText: { type: Boolean, default: true },
})

const svgEl = ref(null)
const ok = ref(false)

function draw() {
  const v = String(props.value || '').trim()
  ok.value = false
  if (!v || !svgEl.value || !/^[\x20-\x7E]+$/.test(v)) return
  try {
    JsBarcode(svgEl.value, v, {
      format: 'CODE128',
      height: props.height,
      width: props.width,
      displayValue: props.showText,
      font: 'Inter, Arial, sans-serif',
      fontSize: 14,
      margin: 6,
      background: 'transparent',
    })
    ok.value = true
  } catch {
    ok.value = false
  }
}

watch(() => [props.value, props.height, props.width], () => nextTick(draw))
onMounted(draw)
</script>

<style scoped>
.barcode-svg {
  max-width: 100%;
  height: auto;
}
</style>
