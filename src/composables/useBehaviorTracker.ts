import { reactive, readonly } from 'vue';

// Records what the visitor does on the page, the way session-replay and analytics
// scripts do. Nothing here leaves the browser; it only feeds the on-page log.

export type LogKind =
    | 'arrive' | 'tab' | 'focus' | 'scroll' | 'select' | 'copy' | 'paste' | 'click'
    | 'rage' | 'idle' | 'exit' | 'resize' | 'context' | 'shortcut' | 'keys'
    | 'network' | 'permission' | 'detect' | 'info';

export interface LogEntry {
    id: number;
    t: number;
    kind: LogKind;
    text: string;
}

// Cursor position as a fraction of the viewport (0..1), so it can be drawn as a screen heatmap.
export interface TrackerPoint {
    x: number;
    y: number;
}

const IDLE_AFTER_MS = 30_000;
const MAX_POINTS = 6000;
const MAX_ENTRIES = 300;

const state = reactive({
    startedAt: Date.now(),
    paused: false,
    entries: [] as LogEntry[],
    tabSwitches: 0,
    timeAwayMs: 0,
    windowBlurs: 0,
    clicks: 0,
    rageClicks: 0,
    keypresses: 0,
    selections: 0,
    copies: 0,
    pastes: 0,
    maxScrollPct: 0,
    mouseDistancePx: 0,
    idlePeriods: 0,
    exitIntents: 0,
    pointCount: 0,
    sectionDwellMs: {} as Record<string, number>,
});

// Mouse points are kept outside reactivity: thousands of them would make Vue slow.
const points: TrackerPoint[] = [];

let started = false;
let nextId = 1;

export function logEvent(kind: LogKind, text: string) {
    state.entries.unshift({ id: nextId++, t: Date.now(), kind, text });
    if (state.entries.length > MAX_ENTRIES) state.entries.length = MAX_ENTRIES;
}

const quote = (text: string, max = 60) => {
    const clean = text.replace(/\s+/g, ' ').trim();
    return '"' + (clean.length > max ? clean.slice(0, max) + '…' : clean) + '"';
};

const formatDuration = (ms: number) => {
    const s = Math.round(ms / 1000);
    if (s < 60) return `${s}s`;
    return `${Math.floor(s / 60)}m ${s % 60}s`;
};

const describeTarget = (el: Element | null): string | null => {
    if (!el) return null;
    const clickable = el.closest('button, a, summary, label, input, select, textarea');
    if (!clickable) return null;
    const label = clickable.getAttribute('aria-label')
        || clickable.getAttribute('title')
        || (clickable as HTMLInputElement).placeholder
        || clickable.textContent
        || '';
    const text = label.replace(/\s+/g, ' ').trim();
    return text ? quote(text, 40) : `a ${clickable.tagName.toLowerCase()}`;
};

function start() {
    if (started || typeof window === 'undefined') return;
    started = true;
    state.startedAt = Date.now();

    const referrer = document.referrer;
    let from = 'directly (typed the address, a bookmark, or an app that hides the referrer)';
    if (referrer) {
        try { from = `from ${new URL(referrer).hostname}`; } catch { from = 'from another page'; }
    }
    logEvent('arrive', `You arrived ${from}.`);
    logEvent('info', 'Started recording your mouse, scrolling, clicks and keystroke timing. No prompt was shown.');

    let lastActivity = Date.now();
    let idle = false;
    const markActive = () => {
        lastActivity = Date.now();
        if (idle) {
            idle = false;
            if (!state.paused) logEvent('idle', 'You\'re back. We noticed the pause.');
        }
    };

    // Mouse movement, sampled every ~50ms.
    let lastSample = 0;
    let lastX: number | null = null;
    let lastY: number | null = null;
    window.addEventListener('mousemove', (e) => {
        markActive();
        if (state.paused) return;
        if (lastX !== null && lastY !== null) {
            state.mouseDistancePx += Math.hypot(e.clientX - lastX, e.clientY - lastY);
        }
        lastX = e.clientX;
        lastY = e.clientY;
        const now = performance.now();
        if (now - lastSample < 50) return;
        lastSample = now;
        points.push({ x: e.clientX / window.innerWidth, y: e.clientY / window.innerHeight });
        if (points.length > MAX_POINTS) points.splice(0, points.length - MAX_POINTS);
        state.pointCount = points.length;
    }, { passive: true });

    // Exit intent: the cursor leaves through the top edge, toward the tabs or address bar.
    let lastExitIntent = 0;
    document.addEventListener('mouseout', (e) => {
        if (state.paused || e.relatedTarget || e.clientY > 0) return;
        if (Date.now() - lastExitIntent < 10_000) return;
        lastExitIntent = Date.now();
        state.exitIntents++;
        logEvent('exit', 'Your cursor headed for the tab bar. Marketers call this "exit intent" and fire their "wait, don\'t go!" pop-ups here.');
    });

    // Tab switches and time away.
    let hiddenAt: number | null = null;
    document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'hidden') {
            hiddenAt = Date.now();
            if (!state.paused) {
                state.tabSwitches++;
                logEvent('tab', 'You switched to another tab or minimized the window.');
            }
        } else if (hiddenAt !== null) {
            const away = Date.now() - hiddenAt;
            hiddenAt = null;
            markActive();
            if (!state.paused) {
                state.timeAwayMs += away;
                logEvent('tab', `You came back after ${formatDuration(away)} away.`);
            }
        }
    });

    // Window blur while the page stays visible: another app, devtools, or the address bar.
    window.addEventListener('blur', () => {
        setTimeout(() => {
            if (state.paused || document.visibilityState !== 'visible') return;
            state.windowBlurs++;
            logEvent('focus', 'You clicked away from the page while it stayed on screen: another window, DevTools, or the address bar.');
        }, 150);
    });

    // Scroll depth milestones.
    const milestones = [25, 50, 75, 100];
    const hit = new Set<number>();
    window.addEventListener('scroll', () => {
        markActive();
        if (state.paused) return;
        const docHeight = document.documentElement.scrollHeight;
        const pct = Math.min(100, Math.round(((window.scrollY + window.innerHeight) / docHeight) * 100));
        if (pct > state.maxScrollPct) state.maxScrollPct = pct;
        for (const m of milestones) {
            if (pct >= m && !hit.has(m)) {
                hit.add(m);
                logEvent('scroll', m === 100 ? 'You scrolled to the very bottom.' : `You've scrolled ${m}% of the page.`);
            }
        }
    }, { passive: true });

    // Clicks and rage clicks.
    let recentClicks: Array<{ t: number; x: number; y: number }> = [];
    window.addEventListener('click', (e) => {
        markActive();
        if (state.paused) return;
        state.clicks++;
        const now = Date.now();
        recentClicks = recentClicks.filter(c => now - c.t < 700 && Math.hypot(c.x - e.clientX, c.y - e.clientY) < 30);
        recentClicks.push({ t: now, x: e.clientX, y: e.clientY });
        if (recentClicks.length === 3) {
            state.rageClicks++;
            logEvent('rage', 'Rage click: three fast clicks in one spot. Analytics tools flag this as frustration.');
        }
        const target = describeTarget(e.target as Element);
        if (target) logEvent('click', `You clicked ${target}.`);
    }, { capture: true });

    window.addEventListener('contextmenu', (e) => {
        if (state.paused) return;
        const target = describeTarget(e.target as Element);
        logEvent('context', `You right-clicked${target ? ' on ' + target : ''}. Looking for "Inspect"?`);
    });

    // Text selection, copy and paste.
    let selectionTimer: number | undefined;
    let lastSelection = '';
    document.addEventListener('selectionchange', () => {
        window.clearTimeout(selectionTimer);
        selectionTimer = window.setTimeout(() => {
            if (state.paused) return;
            const text = window.getSelection()?.toString().trim() ?? '';
            if (text.length >= 3 && text !== lastSelection) {
                lastSelection = text;
                state.selections++;
                logEvent('select', `You highlighted ${quote(text)}.`);
            }
        }, 700);
    });
    document.addEventListener('copy', () => {
        if (state.paused) return;
        state.copies++;
        const text = window.getSelection()?.toString() ?? '';
        logEvent('copy', text.trim() ? `You copied ${quote(text)}.` : 'You copied something.');
    });
    document.addEventListener('paste', (e) => {
        if (state.paused) return;
        state.pastes++;
        const text = e.clipboardData?.getData('text') ?? '';
        logEvent('paste', text ? `You pasted ${quote(text, 40)}. The page can read whatever you paste.` : 'You pasted something.');
    });

    // Keyboard: count keys and catch telling shortcuts. Key contents are never logged.
    let announcedTyping = false;
    window.addEventListener('keydown', (e) => {
        markActive();
        if (state.paused) return;
        state.keypresses++;
        if (!announcedTyping && e.key.length === 1) {
            announcedTyping = true;
            logEvent('keys', 'You started typing. Every keystroke\'s timing is visible to the page.');
        }
        const mod = e.ctrlKey || e.metaKey;
        const key = e.key.toLowerCase();
        if (e.key === 'F12' || (mod && e.shiftKey && ['i', 'j', 'c'].includes(key)) || (e.metaKey && e.altKey && key === 'i')) {
            logEvent('shortcut', 'You pressed the DevTools shortcut. Checking our work?');
        } else if (mod && key === 'f') {
            logEvent('shortcut', 'You opened find-in-page. We can\'t see what you search for, but we know you searched.');
        } else if (mod && key === 'p') {
            logEvent('shortcut', 'You tried to print the page.');
        } else if (mod && key === 's') {
            logEvent('shortcut', 'You tried to save the page.');
        }
    });

    let resizeTimer: number | undefined;
    window.addEventListener('resize', () => {
        window.clearTimeout(resizeTimer);
        resizeTimer = window.setTimeout(() => {
            if (!state.paused) logEvent('resize', `You resized the window to ${window.innerWidth} × ${window.innerHeight}.`);
        }, 600);
    });

    window.addEventListener('beforeprint', () => { if (!state.paused) logEvent('shortcut', 'You opened the print dialog.'); });
    window.addEventListener('online', () => logEvent('network', 'Your connection came back.'));
    window.addEventListener('offline', () => logEvent('network', 'You went offline.'));
    window.addEventListener('touchstart', markActive, { passive: true });

    // Once a second: idle detection, and which section is in the middle of the screen.
    setInterval(() => {
        if (state.paused || document.visibilityState !== 'visible') return;
        if (!idle && Date.now() - lastActivity > IDLE_AFTER_MS) {
            idle = true;
            state.idlePeriods++;
            logEvent('idle', 'You stopped moving for 30 seconds. Reading, or did you walk away?');
        }
        const mid = window.innerHeight / 2;
        for (const section of document.querySelectorAll<HTMLElement>('main section[id]')) {
            const rect = section.getBoundingClientRect();
            if (rect.top <= mid && rect.bottom >= mid) {
                state.sectionDwellMs[section.id] = (state.sectionDwellMs[section.id] || 0) + 1000;
                break;
            }
        }
    }, 1000);
}

function setPaused(paused: boolean) {
    if (paused) logEvent('info', 'You paused recording. Real trackers don\'t offer this button.');
    state.paused = paused;
    if (!paused) logEvent('info', 'Recording resumed.');
}

export function useBehaviorTracker() {
    start();
    return {
        state: readonly(state),
        points: points as readonly TrackerPoint[],
        logEvent,
        setPaused,
    };
}
