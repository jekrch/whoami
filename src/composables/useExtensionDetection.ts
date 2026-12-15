import { reactive, readonly } from 'vue';
import { logEvent } from './useBehaviorTracker';

// Many extensions announce themselves by injecting globals, DOM elements or attributes
// into every page. Any site can look for these traces.

export type ExtensionCategory = 'wallet' | 'writing' | 'password' | 'devtools' | 'appearance' | 'browser';

export interface DetectedExtension {
    id: string;
    name: string;
    category: ExtensionCategory;
    evidence: string;
    inference: string;
}

interface Probe {
    id: string;
    name: string;
    category: ExtensionCategory;
    inference: string;
    check: () => string | null;
}

const w = () => window as any;
const has = (selector: string) => {
    try { return !!document.querySelector(selector); } catch { return false; }
};

const PROBES: Probe[] = [
    {
        id: 'metamask', name: 'MetaMask', category: 'wallet',
        inference: 'You probably hold cryptocurrency. Scam and "investment" advertisers pay a premium to reach you.',
        check: () => w().ethereum?.isMetaMask && !w().ethereum?.isBraveWallet && !w().ethereum?.isRabby ? 'window.ethereum.isMetaMask is set' : null,
    },
    {
        id: 'coinbase', name: 'Coinbase Wallet', category: 'wallet',
        inference: 'You probably hold cryptocurrency.',
        check: () => w().ethereum?.isCoinbaseWallet || w().coinbaseWalletExtension ? 'Coinbase wallet provider injected' : null,
    },
    {
        id: 'rabby', name: 'Rabby Wallet', category: 'wallet',
        inference: 'You probably hold cryptocurrency, and use DeFi apps.',
        check: () => w().ethereum?.isRabby ? 'window.ethereum.isRabby is set' : null,
    },
    {
        id: 'phantom', name: 'Phantom', category: 'wallet',
        inference: 'You probably hold Solana-based crypto.',
        check: () => w().phantom?.solana?.isPhantom || w().solana?.isPhantom ? 'window.phantom.solana is injected' : null,
    },
    {
        id: 'ethereum', name: 'An Ethereum wallet', category: 'wallet',
        inference: 'Some crypto wallet is installed in this browser.',
        check: () => w().ethereum ? 'window.ethereum exists' : null,
    },
    {
        id: 'grammarly', name: 'Grammarly', category: 'writing',
        inference: 'You write a lot for work or school, probably in English.',
        check: () => {
            if (document.body?.hasAttribute('data-gr-ext-installed')) return 'data-gr-ext-installed attribute on <body>';
            if (document.body?.hasAttribute('data-new-gr-c-s-check-loaded')) return 'data-new-gr-c-s-check-loaded attribute on <body>';
            if (has('grammarly-desktop-integration, grammarly-extension')) return '<grammarly-*> element injected';
            return null;
        },
    },
    {
        id: 'languagetool', name: 'LanguageTool', category: 'writing',
        inference: 'You write regularly, possibly in more than one language.',
        check: () => document.documentElement.hasAttribute('data-lt-installed') ? 'data-lt-installed attribute on <html>'
            : has('lt-toolbar, lt-mirror, lt-highlighter') ? '<lt-*> element injected' : null,
    },
    {
        id: 'lastpass', name: 'LastPass', category: 'password',
        inference: 'You use a password manager. Good for you, and also one more identifying trait.',
        check: () => has('[data-lastpass-root], [data-lastpass-icon-root], [data-lastpass-infield]') ? 'data-lastpass-* element injected' : null,
    },
    {
        id: '1password', name: '1Password', category: 'password',
        inference: 'You use a paid password manager. Security-conscious, and probably employed somewhere that pays for it.',
        check: () => has('com-1password-button, com-1password-menu, com-1password-notification, [data-com-onepassword-filled]') ? '<com-1password-*> element injected' : null,
    },
    {
        id: 'dashlane', name: 'Dashlane', category: 'password',
        inference: 'You use a password manager.',
        check: () => has('[data-dashlane-rid], [data-dashlane-label]') ? 'data-dashlane-* attributes on form fields' : null,
    },
    {
        id: 'react-devtools', name: 'React Developer Tools', category: 'devtools',
        inference: 'You\'re a web developer, almost certainly.',
        check: () => w().__REACT_DEVTOOLS_GLOBAL_HOOK__ ? 'window.__REACT_DEVTOOLS_GLOBAL_HOOK__ exists' : null,
    },
    {
        id: 'vue-devtools', name: 'Vue.js devtools', category: 'devtools',
        inference: 'You\'re a web developer who works with Vue.',
        check: () => w().__VUE_DEVTOOLS_GLOBAL_HOOK__ ? 'window.__VUE_DEVTOOLS_GLOBAL_HOOK__ exists' : null,
    },
    {
        id: 'redux-devtools', name: 'Redux DevTools', category: 'devtools',
        inference: 'You\'re a front-end developer.',
        check: () => w().__REDUX_DEVTOOLS_EXTENSION__ ? 'window.__REDUX_DEVTOOLS_EXTENSION__ exists' : null,
    },
    {
        id: 'darkreader', name: 'Dark Reader', category: 'appearance',
        inference: 'You strongly prefer dark interfaces, enough to force them on every site.',
        check: () => has('meta[name="darkreader"], style.darkreader') ? 'Dark Reader <meta>/<style> injected' : null,
    },
    {
        id: 'brave', name: 'Brave browser', category: 'browser',
        inference: 'You chose a privacy-focused browser. Brave says so to any site that asks.',
        check: () => w().navigator?.brave && typeof w().navigator.brave.isBrave === 'function' ? 'navigator.brave exists' : null,
    },
];

const state = reactive({
    detected: [] as DetectedExtension[],
    walletsAnnounced: [] as string[],
    probeNames: PROBES.filter(p => p.id !== 'ethereum').map(p => p.name),
});

let started = false;

function runProbes() {
    for (const probe of PROBES) {
        if (state.detected.some(d => d.id === probe.id)) continue;
        let evidence: string | null = null;
        try { evidence = probe.check(); } catch { evidence = null; }
        if (!evidence) continue;
        // The generic wallet probe is only worth showing when no specific wallet matched.
        if (probe.id === 'ethereum' && state.detected.some(d => d.category === 'wallet')) continue;
        state.detected.push({ id: probe.id, name: probe.name, category: probe.category, evidence, inference: probe.inference });
        logEvent('detect', `Spotted ${probe.name} in this page (${evidence}).`);
    }
    if (state.detected.some(d => d.category === 'wallet' && d.id !== 'ethereum')) {
        const i = state.detected.findIndex(d => d.id === 'ethereum');
        if (i >= 0) state.detected.splice(i, 1);
    }
}

function start() {
    if (started || typeof window === 'undefined') return;
    started = true;

    // EIP-6963: wallets announce their own name to any page that asks.
    window.addEventListener('eip6963:announceProvider', (event: any) => {
        const info = event?.detail?.info;
        const name: string | undefined = info?.name;
        if (!name || state.walletsAnnounced.includes(name)) return;
        state.walletsAnnounced.push(name);
        const id = 'eip6963:' + (info.rdns || name);
        if (!state.detected.some(d => d.id === id || d.name === name)) {
            state.detected.push({
                id, name, category: 'wallet',
                evidence: `announced itself via EIP-6963${info.rdns ? ` (${info.rdns})` : ''}`,
                inference: 'You probably hold cryptocurrency.',
            });
            logEvent('detect', `Your ${name} wallet introduced itself to this page.`);
        }
    });
    window.dispatchEvent(new Event('eip6963:requestProvider'));

    runProbes();
    // Several extensions inject late, or only once you focus a text field. Keep watching.
    let timer: number | undefined;
    const observer = new MutationObserver(() => {
        window.clearTimeout(timer);
        timer = window.setTimeout(runProbes, 800);
    });
    observer.observe(document.documentElement, { childList: true, subtree: true, attributes: true });
    setTimeout(runProbes, 2000);
}

export function useExtensionDetection() {
    start();
    return { state: readonly(state), recheck: runProbes };
}
