import { reactive, readonly } from 'vue';
import { logEvent } from './useBehaviorTracker';

// Asks a public STUN server which address our UDP traffic comes from. If that differs
// from the address our HTTP requests come from, a VPN or proxy isn't covering WebRTC.

export type LeakVerdict = 'pending' | 'unsupported' | 'blocked' | 'match' | 'mismatch' | 'different-family';

const STUN_URL = 'stun:stun.l.google.com:19302';

const state = reactive({
    status: 'idle' as 'idle' | 'running' | 'done' | 'unsupported',
    publicIPs: [] as string[],
    localAddresses: [] as string[],
    exposedLocalIPs: [] as string[],
    usesMdns: false,
});

const isIPv4 = (ip: string) => /^\d{1,3}(\.\d{1,3}){3}$/.test(ip);
const isPrivateV4 = (ip: string) =>
    /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|169\.254\.|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.)/.test(ip);

export async function runLeakTest(): Promise<void> {
    if (typeof window === 'undefined' || !('RTCPeerConnection' in window)) {
        state.status = 'unsupported';
        return;
    }
    state.status = 'running';
    state.publicIPs = [];
    state.localAddresses = [];
    state.exposedLocalIPs = [];
    state.usesMdns = false;

    let pc: RTCPeerConnection;
    try {
        pc = new RTCPeerConnection({ iceServers: [{ urls: STUN_URL }] });
    } catch {
        state.status = 'unsupported';
        return;
    }

    const publicIPs = new Set<string>();
    const locals = new Set<string>();

    await new Promise<void>((resolve) => {
        const finish = () => resolve();
        pc.onicecandidate = (e) => {
            if (!e.candidate) return finish();
            // candidate:<foundation> <component> <protocol> <priority> <address> <port> typ <type> ...
            const parts = e.candidate.candidate.split(' ');
            const address = parts[4];
            const type = parts[7];
            if (!address) return;
            if (type === 'srflx') publicIPs.add(address);
            else if (type === 'host') locals.add(address);
        };
        pc.onicegatheringstatechange = () => {
            if (pc.iceGatheringState === 'complete') finish();
        };
        pc.createDataChannel('whoami');
        pc.createOffer()
            .then(offer => pc.setLocalDescription(offer))
            .catch(finish);
        setTimeout(finish, 5000);
    });
    pc.close();

    state.publicIPs = [...publicIPs];
    state.localAddresses = [...locals];
    state.usesMdns = [...locals].some(a => a.endsWith('.local'));
    state.exposedLocalIPs = [...locals].filter(a => isIPv4(a) && isPrivateV4(a));
    state.status = 'done';

    if (state.publicIPs.length) logEvent('network', `Asked a STUN server for your address over UDP: ${state.publicIPs.join(', ')}.`);
    if (state.exposedLocalIPs.length) logEvent('network', `Your local network address leaked: ${state.exposedLocalIPs.join(', ')}.`);
}

export function leakVerdict(httpIP: string | undefined): LeakVerdict {
    if (state.status === 'unsupported') return 'unsupported';
    if (state.status !== 'done') return 'pending';
    if (!state.publicIPs.length) return 'blocked';
    if (!httpIP || !isIPv4(httpIP)) return 'pending';
    const v4 = state.publicIPs.filter(isIPv4);
    if (!v4.length) return 'different-family';
    return v4.includes(httpIP) ? 'match' : 'mismatch';
}

export function useWebRTCLeak() {
    return { state: readonly(state), run: runLeakTest, verdict: leakVerdict };
}
