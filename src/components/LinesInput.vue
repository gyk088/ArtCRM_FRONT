<template>
  <!-- Список строк в одном поле: одна строка — один пункт -->
  <a-textarea
    :value="text"
    :auto-size="{ minRows, maxRows: 12 }"
    :maxlength="6000"
    :placeholder="placeholder"
    @update:value="onInput"
  />
</template>

<script setup>
// Пустые строки сохраняются, пока человек печатает (иначе Enter «не работает»);
// выбрасываются при сохранении (SiteSettingsPanel → cleanTexts).
import { ref, watch } from 'vue'

const props = defineProps({
  value: { type: Array, default: () => [] },
  minRows: { type: Number, default: 3 },
  placeholder: { type: String, default: 'Один пункт — одна строка' },
})
const emit = defineEmits(['update:value'])

const text = ref((props.value || []).join('\n'))
let own = false

watch(() => props.value, (v) => {
  if (own) { own = false; return }
  text.value = (v || []).join('\n')
})

function onInput(v) {
  text.value = v
  own = true
  emit('update:value', String(v).split('\n'))
}
</script>
