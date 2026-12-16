import { ref } from 'vue';

// Whether the shell is open. Shared by the top bar's button and the shell itself.
const open = ref(false);

export const useShell = () => ({
  open,
  toggle: (to?: boolean) => { open.value = to ?? !open.value; },
});
