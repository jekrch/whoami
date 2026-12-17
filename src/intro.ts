import { ref } from 'vue';

// The shell prompt shown in the page header.
export const COMMAND = './whoami --all';
export const HOST = typeof location !== 'undefined' ? location.hostname || 'localhost' : 'localhost';
/** A braille spinner, one glyph per frame. */
export const SPIN = '⠋⠙⠹⠸⠼⠴⠦⠧⠇⠏';

/** True while the intro is on screen. Its title stands in for the page's
 *  until it has glided into place, so the page keeps its own hidden till then. */
export const introPlaying = ref(false);
