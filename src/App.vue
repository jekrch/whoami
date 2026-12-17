<script setup lang="ts">
import { nextTick, ref } from 'vue';
import UserDashboard from './components/UserInfoItem.vue';
import Intro from './components/Intro.vue';
import { useBehaviorTracker } from './composables/useBehaviorTracker';
import { useExtensionDetection } from './composables/useExtensionDetection';
import { useDeviceSignals } from './composables/useDeviceSignals';
import { useLocalContext } from './composables/useLocalContext';
import { useDigitalFingerprint } from './composables/useDigitalFingerprint';
import { reducedMotion } from './composables/useMotion';
import { introPlaying } from './intro';

// Start watching and reading right away: the log covers the intro too, and the
// read runs while the intro is up.
useBehaviorTracker();
useExtensionDetection();
useDeviceSignals();
useLocalContext();
useDigitalFingerprint();

// The page mounts under the intro once the read is done, so the work of
// building it happens out of sight, then the intro hands over to it.
introPlaying.value = !reducedMotion();
const showPage = ref(!introPlaying.value);
const leaving = ref(false);

const onReady = async () => {
  showPage.value = true;
  await nextTick();
  // Let the page lay out and paint once before the intro starts to leave.
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  leaving.value = true;
};
</script>

<template>
  <div>
    <UserDashboard v-if="showPage" />
    <Intro v-if="introPlaying" :leaving="leaving" @ready="onReady" @gone="introPlaying = false" />
  </div>
</template>
