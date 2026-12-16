<template>
  <div class="kv">
    <dt>{{ label }}</dt>
    <span class="kv-leader" aria-hidden="true"></span>
    <dd :class="valueClass">
      <slot :value="value" :displayValue="display">
        <span v-if="isNully(value)" class="text-fog">n/a</span>
        <span v-else-if="typeof value === 'boolean'" class="inline-flex items-center gap-2">
          <span class="h-1.5 w-1.5 rounded-full" :class="value ? 'bg-mint' : 'bg-fog'"></span>{{ value ? 'yes' : 'no' }}
        </span>
        <span v-else-if="Array.isArray(value)">{{ value.length ? value.join(', ') : 'none' }}</span>
        <span v-else-if="typeof value === 'object'" class="break-all">{{ JSON.stringify(value) }}</span>
        <ScrambleText v-else-if="redact" :text="display" redact :delay="450" />
        <template v-else>{{ display }}</template>
      </slot>
    </dd>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import ScrambleText from './ScrambleText.vue';

const props = defineProps<{
  label: string;
  value: any;
  valueClass?: string;
  unit?: string; // appended to plain values
  /** Reveal the value from under a redaction bar. For the sensitive ones. */
  redact?: boolean;
}>();

const isNully = (val: any): boolean =>
  val === undefined || val === null || (typeof val === 'string' && (val.trim() === '' || val === 'N/A'));

const display = computed(() => {
  const v = props.value;
  if (isNully(v) || typeof v === 'object' || typeof v === 'boolean') return String(v);
  return String(v) + (props.unit || '');
});
</script>
