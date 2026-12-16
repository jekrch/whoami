import { computed, ref, watch } from 'vue';
import { useDigitalFingerprint } from './useDigitalFingerprint';
import { useBehaviorTracker } from './useBehaviorTracker';
import { useExtensionDetection } from './useExtensionDetection';
import { useWebRTCLeak } from './useWebRTCLeak';
import { useDeviceSignals } from './useDeviceSignals';
import { useLocalContext } from './useLocalContext';

// Turns raw browser signals into the kind of conclusions a data broker or ad network
// would draw, plus the exposures behind them and what to do about each.

export type Confidence = 'high' | 'medium' | 'low';

export interface Inference {
    id: string;
    category: string;
    claim: string;
    detail?: string;
    confidence: Confidence;
    evidence: string[];
    segments?: string[];
    sensitive?: boolean;
    live?: boolean;
}

export interface Exposure {
    id: string;
    severity: 'high' | 'medium' | 'low';
    title: string;
    detail: string;
    fix: string;
}

export interface Strength {
    id: string;
    title: string;
    detail: string;
}

const DEV_FONTS = ['Fira Code', 'JetBrains Mono', 'Cascadia Code', 'Cascadia Mono', 'Source Code Pro', 'Hack', 'Inconsolata', 'SF Mono', 'IBM Plex Mono', 'Roboto Mono', 'Victor Mono'];
const ADOBE_FONTS = ['Myriad Pro', 'Minion Pro', 'Adobe Garamond Pro', 'Adobe Caslon Pro', 'Trajan Pro', 'Brush Script Std', 'Lithos Pro'];
const OFFICE_FONTS = ['Calibri', 'Cambria', 'Candara', 'Corbel', 'Constantia', 'Aptos'];

// Default "looks like" resolutions of Apple built-in displays.
const MAC_SCREENS: Record<string, string> = {
    '1440x900': '13-inch MacBook Air (M1) or older 13-inch MacBook Pro',
    '1470x956': '13-inch MacBook Air (M2 or later)',
    '1440x932': '15-inch MacBook Air',
    '1512x982': '14-inch MacBook Pro',
    '1728x1117': '16-inch MacBook Pro',
    '2240x1260': '24-inch iMac',
};
const MAC_LAPTOP_SCREENS = ['1440x900', '1470x956', '1440x932', '1512x982', '1728x1117'];

const IPHONE_SCREENS: Record<string, string> = {
    '320x568': 'iPhone SE (1st generation)',
    '375x667': 'iPhone SE (2nd/3rd generation) or iPhone 6–8',
    '375x812': 'iPhone X, XS, 11 Pro, or a mini',
    '414x896': 'iPhone XR, 11, XS Max or 11 Pro Max',
    '390x844': 'iPhone 12, 13 or 14',
    '428x926': 'iPhone 12/13 Pro Max or 14 Plus',
    '393x852': 'iPhone 14 Pro, 15, 15 Pro or 16',
    '430x932': 'iPhone 14 Pro Max, 15 Plus, 15 Pro Max or 16 Plus',
    '402x874': 'iPhone 16 Pro or a later Pro',
    '440x956': 'iPhone 16 Pro Max or a later Pro Max',
};

const MACOS_NAMES: Record<number, string> = { 11: 'Big Sur', 12: 'Monterey', 13: 'Ventura', 14: 'Sonoma', 15: 'Sequoia', 26: 'Tahoe' };

const DATACENTER_RE = /(hosting|datacenter|data center|\bvps\b|digitalocean|amazon|\baws\b|google cloud|microsoft azure|\bovh|hetzner|linode|akamai|m247|datacamp|cdn77|leaseweb|choopa|vultr|contabo|mullvad|nordvpn|tefincom|expressvpn|proton|surfshark|private internet access|packethub|clouvider|tzulo|zenlayer|quadranet|psychz|g-core|gcore|cloudflare|fastly|oracle|alibaba|tencent)/i;
const MOBILE_RE = /(t-mobile|wireless|mobility|cellular|cellco|sprint|cricket|metro ?pcs|us cellular|mobile)/i;
const UNIVERSITY_RE = /(universit|college|\bschool\b|institute of technology|\.edu\b|polytechnic|research network|janet|internet2)/i;
const RESIDENTIAL_RE = /(comcast|spectrum|charter|cox comm|centurylink|lumen|frontier|optimum|altice|fios|xfinity|mediacom|windstream|astound|\brcn\b|suddenlink|sonic|google fiber|at&t (internet|services|corp)|bt public|british telecom|sky uk|virgin media|talktalk|rogers|bell canada|shaw|telus|videotron|deutsche telekom|vodafone gmbh|kabel|free sas|orange|\bsfr\b|movistar|telefonica|kpn|ziggo|telstra|optus|\btpg\b|bigpipe|spark new zealand)/i;

const cleanGpu = (renderer: string | null | undefined): string | null => {
    if (!renderer) return null;
    let r = renderer;
    const angle = r.match(/^ANGLE \((.*)\)$/);
    if (angle) {
        const parts = angle[1].split(', ');
        r = parts[1] || parts[0];
    }
    r = r.replace(/^ANGLE Metal Renderer:\s*/i, '')
        .replace(/\s*\(0x[0-9a-f]+\)/ig, '')
        .replace(/\s+Direct3D.*$/i, '')
        .replace(/\s+vs_\d.*$/i, '')
        .replace(/\/PCIe\/SSE2/i, '')
        .replace(/,? or similar$/i, '')
        .replace(/\s+\(TM\)/g, '')
        .trim();
    return r || null;
};

const tzOffsetMinutes = (tz: string, date = new Date()): number | null => {
    try {
        const dtf = new Intl.DateTimeFormat('en-US', {
            timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit',
            hour: '2-digit', minute: '2-digit', second: '2-digit',
        });
        const p = Object.fromEntries(dtf.formatToParts(date).map(x => [x.type, x.value]));
        const asUTC = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second);
        return Math.round((asUTC - (date.getTime() - date.getMilliseconds())) / 60000);
    } catch {
        return null;
    }
};

const tzCity = (tz: string) => (tz.split('/').pop() || tz).replace(/_/g, ' ');

const displayName = (code: string, type: 'language' | 'region'): string => {
    try {
        return new Intl.DisplayNames(['en'], { type }).of(code) || code;
    } catch {
        return code;
    }
};

const ordinal = (n: number) => {
    const s = ['th', 'st', 'nd', 'rd'];
    const v = n % 100;
    return n + (s[(v - 20) % 10] || s[v] || s[0]);
};

const listJoin = (items: string[]) => {
    if (items.length <= 1) return items.join('');
    return items.slice(0, -1).join(', ') + ' and ' + items[items.length - 1];
};

export const formatDuration = (ms: number) => {
    const s = Math.round(ms / 1000);
    if (s < 60) return `${s}s`;
    const m = Math.floor(s / 60);
    if (m < 60) return `${m}m ${s % 60}s`;
    return `${Math.floor(m / 60)}h ${m % 60}m`;
};

const sectionLabel = (id: string) =>
    document.getElementById(id)?.querySelector('h2')?.textContent?.replace(/\s+/g, ' ').trim() || id;

let instance: ReturnType<typeof createInferences> | null = null;

export function useInferences() {
    if (!instance) instance = createInferences();
    return instance;
}

function createInferences() {
    const fp = useDigitalFingerprint();
    const tracker = useBehaviorTracker();
    const extensions = useExtensionDetection();
    const rtc = useWebRTCLeak();
    const { signals } = useDeviceSignals();
    const local = useLocalContext();

    const now = ref(Date.now());
    setInterval(() => { now.value = Date.now(); }, 15_000);

    // The leak test needs the HTTP-visible IP first.
    watch(() => fp.isLoading.value, (loading) => { if (!loading) rtc.run(); }, { immediate: true });

    const facts = computed(() => {
        const u = fp.userInfo;
        const ch = fp.clientHints;
        const ua = u.userAgent || '';
        const renderer = fp.webglFingerprint.renderer;
        const gpu = cleanGpu(renderer);
        const gpuMasked = !renderer || /^(Apple GPU|Mozilla|WebKit WebGL|Generic Renderer|Disabled)$/i.test(renderer.trim());
        const fontsFound = Object.keys(fp.fonts.available).filter(f => fp.fonts.available[f]);

        const isIOS = /iPhone|iPod/.test(ua);
        const isIPad = /iPad/.test(ua) || (/Macintosh/.test(ua) && u.maxTouchPoints > 1);
        const isAndroid = /Android/.test(ua);
        const isMac = /Macintosh|Mac OS X/.test(ua) && !isIPad && !isIOS;
        const isWindows = /Windows/.test(ua);
        const isChromeOS = /CrOS/.test(ua);
        const isLinux = /Linux/.test(ua) && !isAndroid && !isChromeOS;
        const isSafari = /Safari/.test(ua) && !/Chrome|Chromium|CriOS|FxiOS|EdgiOS|Edg\//.test(ua);
        const isFirefox = /Firefox\//.test(ua);
        const browser = /Edg\//.test(ua) ? 'Edge' : /OPR\//.test(ua) ? 'Opera' : isFirefox ? 'Firefox'
            : (window.navigator as any).brave ? 'Brave' : /Chrome\//.test(ua) ? 'Chrome' : isSafari ? 'Safari' : 'your browser';

        const jsTz = fp.timezoneInfo.timezone;
        const ipTz = u.ipTimezone;
        const jsOffset = -new Date(now.value).getTimezoneOffset();
        const ipOffset = ipTz ? tzOffsetMinutes(ipTz, new Date(now.value)) : null;
        const tzMismatch = ipOffset !== null && ipOffset !== jsOffset;

        const ispName = (u.isp || '').replace(/^AS\d+\s+/, '');
        const datacenter = !!ispName && DATACENTER_RE.test(ispName);
        const privateRelay = isSafari && /(cloudflare|akamai|fastly)/i.test(ispName);
        const rtcVerdict = rtc.verdict(u.ipAddress);
        const vpnLikely = datacenter || tzMismatch || rtcVerdict === 'mismatch' || privateRelay;
        const ipOk = !!u.ipAddress && u.ipAddress !== 'Error fetching';

        const platformMajor = ch.platformVersion ? parseInt(ch.platformVersion.split('.')[0], 10) : null;
        let osTruth: string | null = null;
        if (isWindows && platformMajor !== null) osTruth = platformMajor >= 13 ? 'Windows 11' : platformMajor > 0 ? 'Windows 10' : null;
        if (isMac && platformMajor !== null && platformMajor >= 11) {
            osTruth = `macOS ${platformMajor}${MACOS_NAMES[platformMajor] ? ' ' + MACOS_NAMES[platformMajor] : ''}`;
        }

        const date = new Date(now.value);
        const hour = date.getHours();
        const weekday = date.toLocaleDateString('en-US', { weekday: 'long' });
        const isWeekend = date.getDay() === 0 || date.getDay() === 6;
        const timeStr = date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });

        const battery = u.battery && !u.battery.error ? u.battery : null;
        const languages = (u.languages || '').split(',').map(s => s.trim()).filter(Boolean);

        return {
            u, ch, ua, renderer, gpu, gpuMasked, fontsFound,
            isIOS, isIPad, isAndroid, isMac, isWindows, isChromeOS, isLinux, isSafari, isFirefox, browser,
            jsTz, ipTz, tzMismatch, ispName, datacenter, privateRelay, rtcVerdict, vpnLikely, ipOk,
            osTruth, hour, weekday, isWeekend, timeStr, battery, languages,
            devFonts: fontsFound.filter(f => DEV_FONTS.includes(f)),
            adobeFonts: fontsFound.filter(f => ADOBE_FONTS.includes(f)),
            officeFonts: fontsFound.filter(f => OFFICE_FONTS.includes(f)),
        };
    });

    // ---- Device -------------------------------------------------------------
    const device = computed(() => {
        const f = facts.value;
        const u = f.u;
        const screenKey = `${u.screenWidth}x${u.screenHeight}`;
        const portraitKey = `${Math.min(u.screenWidth, u.screenHeight)}x${Math.max(u.screenWidth, u.screenHeight)}`;
        const evidence: string[] = [];
        let name = 'a computer';
        let confidence: Confidence = 'low';
        let formFactor: 'phone' | 'tablet' | 'laptop' | 'desktop' | 'unknown' = 'unknown';
        let tier: 'budget' | 'mid' | 'premium' | null = null;
        const appleChip = f.gpu?.match(/Apple (M\d+(?: (?:Pro|Max|Ultra))?)/)?.[1] ?? null;

        if (f.gpu) evidence.push(`Graphics: ${f.gpu}`);
        evidence.push(`Screen: ${u.screenWidth} × ${u.screenHeight} at ${u.devicePixelRatio}× pixel density`);

        const softwareGpu = !!f.gpu && /(SwiftShader|llvmpipe|softpipe|Microsoft Basic Render|VMware|VirtualBox|Parallels|virgl)/i.test(f.gpu);

        if (softwareGpu) {
            name = 'a virtual machine, remote desktop, or a computer with no graphics driver';
            confidence = 'medium';
            evidence.push(`"${f.gpu}" is a software or virtual graphics adapter, not real hardware`);
        } else if (f.isIOS) {
            formFactor = 'phone';
            name = IPHONE_SCREENS[portraitKey] ? `an ${IPHONE_SCREENS[portraitKey]}` : 'an iPhone';
            confidence = IPHONE_SCREENS[portraitKey] ? 'medium' : 'high';
            evidence.push('User agent says iPhone');
        } else if (f.isIPad) {
            formFactor = 'tablet';
            name = 'an iPad';
            confidence = 'high';
            evidence.push(`Mac user agent but ${u.maxTouchPoints} touch points: iPads pretend to be Macs`);
        } else if (f.isAndroid) {
            formFactor = /Mobile/.test(f.ua) ? 'phone' : 'tablet';
            if (f.ch.model) {
                name = `a ${f.ch.model}`;
                confidence = 'high';
                evidence.push(`Client hints report the model: "${f.ch.model}"`);
            } else {
                name = `an Android ${formFactor}`;
                confidence = 'high';
            }
            if (f.gpu && /Adreno/i.test(f.gpu)) evidence.push('Adreno GPU means a Qualcomm Snapdragon chip');
            if (f.gpu && /Mali/i.test(f.gpu)) evidence.push('Mali GPU means a Samsung Exynos, MediaTek or Tensor chip');
        } else if (f.isMac) {
            if (appleChip) {
                const model = MAC_SCREENS[screenKey];
                if (model && u.devicePixelRatio >= 2) {
                    name = `a ${model} with an Apple ${appleChip} chip`;
                    confidence = 'medium';
                    formFactor = MAC_LAPTOP_SCREENS.includes(screenKey) ? 'laptop' : 'desktop';
                    evidence.push(`${u.screenWidth} × ${u.screenHeight} is the default resolution of the ${model}`);
                } else if (/Max|Ultra/.test(appleChip)) {
                    name = `a Mac with an Apple ${appleChip} chip (a Mac Studio or a docked MacBook Pro)`;
                    confidence = 'medium';
                } else {
                    name = `a Mac with an Apple ${appleChip} chip`;
                    confidence = 'high';
                }
                if (!model && u.devicePixelRatio === 1) evidence.push('1× pixel density on Apple Silicon: an external monitor');
                tier = /Pro|Max|Ultra/.test(appleChip) ? 'premium' : 'mid';
            } else {
                name = f.ch.architecture === 'arm' ? 'an Apple Silicon Mac' : 'a Mac';
                confidence = 'medium';
                if (f.ch.architecture) evidence.push(`Client hints report a ${f.ch.architecture} CPU`);
            }
        } else if (f.isChromeOS) {
            name = 'a Chromebook';
            formFactor = 'laptop';
            confidence = 'high';
            tier = 'budget';
        } else if (f.isWindows || f.isLinux) {
            const os = f.isWindows ? 'Windows' : 'Linux';
            const discrete = f.gpu && /(GeForce|RTX|GTX|Radeon RX|Radeon Pro|Arc A\d)/i.test(f.gpu);
            const laptopGpu = f.gpu && /Laptop|Mobile|Max-Q/i.test(f.gpu);
            if (discrete) {
                name = `a ${os} ${laptopGpu ? 'gaming laptop' : 'PC'} with an ${f.gpu}`;
                confidence = 'high';
                if (laptopGpu) formFactor = 'laptop';
            } else if (f.gpu && /Intel|Iris|UHD|HD Graphics|Radeon\(TM\)|Radeon Graphics|Vega/i.test(f.gpu)) {
                name = `a ${os} laptop or office PC with integrated graphics (${f.gpu})`;
                confidence = 'medium';
            } else {
                name = `a ${os} computer`;
                confidence = 'high';
            }
            if (f.gpu && (/RTX\s?(40|50)\d0/i.test(f.gpu) || /RTX\s?30[789]0/i.test(f.gpu) || /RX\s?(7[89]|9\d)\d\d/i.test(f.gpu))) tier = 'premium';
            else if (discrete) tier = 'mid';
        }

        const cores = typeof u.cpuCores === 'number' ? u.cpuCores : null;
        const memory = typeof u.deviceMemory === 'number' ? u.deviceMemory : null;
        if (cores) evidence.push(`${cores} CPU threads`);
        if (memory) evidence.push(`Reports ${memory} GB of memory (browsers cap this at 8)`);
        if (!tier && cores && !softwareGpu) {
            if (cores >= 16) tier = 'premium';
            else if (cores <= 4 && (memory === null || memory <= 4)) tier = 'budget';
            else tier = 'mid';
        }

        // Battery: a discharging battery settles laptop vs desktop.
        const b = f.battery;
        if (b && formFactor !== 'phone' && formFactor !== 'tablet') {
            if (!b.charging || b.level < 100) {
                formFactor = 'laptop';
                evidence.push(`Battery at ${Math.round(b.level)}%${b.charging ? ', charging' : ', on battery power'}`);
            } else if (formFactor === 'unknown') {
                formFactor = 'desktop';
                evidence.push('Battery reads 100% and charging: a desktop, or a laptop left plugged in');
            }
        }

        let os = '';
        if (f.osTruth) os = f.osTruth;
        else if (f.isIOS || f.isIPad) os = 'iOS';
        else if (f.isAndroid) os = 'Android';
        else if (f.isLinux) os = 'Linux';
        const osPhrase = os && !name.includes(os) ? `, running ${os}` : '';

        return { name, confidence, formFactor, tier, evidence, osPhrase };
    });

    // ---- Inferences ---------------------------------------------------------
    const inferences = computed<Inference[]>(() => {
        const f = facts.value;
        const u = f.u;
        const d = device.value;
        const t = tracker.state;
        const out: Inference[] = [];

        out.push({
            id: 'device', category: 'Device',
            claim: `You're using ${d.name}${d.osPhrase}, in ${f.browser}.`,
            confidence: d.confidence, evidence: d.evidence,
            segments: [
                ...(f.isMac || f.isIOS || f.isIPad ? ['Apple ecosystem'] : []),
                ...(d.formFactor === 'phone' ? ['Mobile-first'] : []),
            ],
        });

        if (d.tier) {
            const label = d.tier === 'premium' ? 'a premium machine (typically $1,800 or more)'
                : d.tier === 'budget' ? 'a budget or older machine' : 'a mid-range machine';
            out.push({
                id: 'tier', category: 'Device',
                claim: `Your device looks like ${label}.`,
                detail: 'Ad networks use device price as a stand-in for income. Travel and shopping sites have been caught showing pricier options to Mac users.',
                confidence: 'low', evidence: d.evidence.slice(0, 3),
                segments: d.tier === 'premium' ? ['Affluent', 'Premium tech buyer'] : d.tier === 'budget' ? ['Value shopper'] : [],
            });
        }

        if (f.osTruth && ((f.isWindows && f.osTruth === 'Windows 11') || f.isMac)) {
            out.push({
                id: 'os-truth', category: 'Software',
                claim: `Your user agent hides your OS version, but ${f.browser} tells any script you're on ${f.osTruth}.`,
                confidence: 'high',
                evidence: [`User agent: "${f.isWindows ? 'Windows NT 10.0' : 'Mac OS X 10_15_7'}" (frozen on purpose)`, `Client hint platformVersion: ${f.ch.platformVersion}`],
            });
        }

        if ((window.screen as any).isExtended === true) {
            out.push({
                id: 'multi-monitor', category: 'Device',
                claim: 'You use more than one monitor.',
                confidence: 'high', evidence: ['screen.isExtended is true'],
                segments: ['Power user'],
            });
        }

        // Location & network
        if (f.ipOk && f.vpnLikely) {
            const ev: string[] = [];
            if (f.datacenter) ev.push(`Your IP belongs to ${f.ispName}, a hosting/VPN network, not a home ISP`);
            if (f.privateRelay) ev.push(`Safari traffic from ${f.ispName}: looks like iCloud Private Relay`);
            if (f.tzMismatch) ev.push(`Your IP is in the ${f.ipTz} time zone, but your computer's clock is set to ${f.jsTz}`);
            if (f.rtcVerdict === 'mismatch') ev.push(`WebRTC revealed a different public IP: ${rtc.state.publicIPs.join(', ')}`);
            out.push({
                id: 'vpn', category: 'Location',
                claim: f.privateRelay && !f.datacenter ? 'You\'re using iCloud Private Relay.' : 'You\'re using a VPN or proxy.',
                confidence: ev.length >= 2 ? 'high' : 'medium', evidence: ev,
                segments: ['Privacy-conscious'],
            });
            if (f.tzMismatch && f.jsTz) {
                out.push({
                    id: 'real-location', category: 'Location',
                    claim: `You're probably really in the ${tzCity(f.jsTz)} time zone, not ${u.city || 'where your VPN exits'}.`,
                    detail: 'A VPN changes your IP address, not your computer\'s clock.',
                    confidence: 'medium',
                    evidence: [`System time zone: ${f.jsTz}`, `VPN exit: ${[u.city, u.country].filter(Boolean).join(', ')} (${f.ipTz})`],
                });
            }
        } else if (f.ipOk && u.city) {
            out.push({
                id: 'location', category: 'Location',
                claim: `You're in or near ${[u.city, u.region].filter(Boolean).join(', ')}${u.country ? ` (${displayName(u.country, 'region')})` : ''}.`,
                detail: 'IP geolocation is usually right about the city, and sometimes about the neighbourhood.',
                confidence: 'medium',
                evidence: [`IP address ${u.ipAddress}`, `Network: ${f.ispName || 'unknown'}`, `Your clock's time zone (${f.jsTz}) agrees with the IP's`],
            });
        }

        if (f.ipOk && f.ispName && !f.datacenter) {
            if (UNIVERSITY_RE.test(f.ispName)) {
                out.push({
                    id: 'university', category: 'Network',
                    claim: 'You\'re on a university network: a student, researcher or staff member.',
                    confidence: 'medium', evidence: [`Network owner: ${f.ispName}`], segments: ['Higher education'],
                });
            } else if (MOBILE_RE.test(f.ispName)) {
                out.push({
                    id: 'cellular', category: 'Network',
                    claim: `You're on mobile data from ${f.ispName}.`,
                    confidence: 'medium', evidence: [`Network owner: ${f.ispName}`], segments: ['On the go'],
                });
            } else if (RESIDENTIAL_RE.test(f.ispName)) {
                const workHours = !f.isWeekend && f.hour >= 9 && f.hour < 17;
                out.push({
                    id: 'home', category: 'Network',
                    claim: workHours ? `You're on home broadband in the middle of a ${f.weekday}: probably working from home.` : 'You\'re at home, on residential broadband.',
                    confidence: workHours ? 'low' : 'medium',
                    evidence: [`Network owner: ${f.ispName} (a residential ISP)`, `Local time: ${f.timeStr}, ${f.weekday}`],
                    segments: workHours ? ['Remote worker'] : [],
                });
            }
        }

        if (u.saveData) {
            out.push({
                id: 'save-data', category: 'Network',
                claim: 'You\'re on a limited data plan, or trying to save data.',
                confidence: 'medium', evidence: ['Data Saver mode is on'], segments: ['Price-sensitive'],
            });
        }

        // Time & habits
        if (f.hour >= 23 || f.hour < 5) {
            out.push({
                id: 'night', category: 'Time & habits',
                claim: `It's ${f.timeStr} where you are. You're up late.`,
                confidence: 'high', evidence: [`Local clock: ${f.timeStr}, ${f.weekday}`], segments: ['Night owl'],
            });
        } else if (!f.isWeekend && f.hour >= 9 && f.hour < 17) {
            out.push({
                id: 'work-hours', category: 'Time & habits',
                claim: `You're browsing at ${f.timeStr} on a ${f.weekday}, during working hours.`,
                confidence: 'high', evidence: [`Local clock: ${f.timeStr}, ${f.weekday}`],
            });
        }

        const b = f.battery;
        if (b && (!b.charging || b.level < 100)) {
            const low = !b.charging && b.level <= 20;
            out.push({
                id: 'battery', category: 'Time & habits',
                claim: low ? `Your battery is at ${Math.round(b.level)}% and draining.` : b.charging ? `You're plugged in and charging (${Math.round(b.level)}%).` : `You're running on battery (${Math.round(b.level)}%), away from a charger.`,
                detail: low ? 'Uber\'s head of economic research once said riders with low batteries are more willing to accept surge pricing.' : undefined,
                confidence: 'high',
                evidence: [`Battery API: ${Math.round(b.level)}%, ${b.charging ? 'charging' : 'discharging'}`],
            });
        }

        // Languages
        if (f.languages.length) {
            const bases = [...new Set(f.languages.map(l => l.split('-')[0]))];
            const names = bases.map(l => displayName(l, 'language'));
            if (bases.length > 1) {
                out.push({
                    id: 'languages', category: 'Languages',
                    claim: `You read ${listJoin(names)}.`,
                    confidence: 'high', evidence: [`Browser languages: ${f.languages.join(', ')}`],
                    segments: ['Multilingual'],
                });
            }
            const primary = f.languages[0];
            const region = primary.split('-')[1]?.toUpperCase();
            if (region && /^[A-Z]{2}$/.test(region) && u.country && region !== u.country && !f.vpnLikely) {
                out.push({
                    id: 'abroad', category: 'Languages',
                    claim: `Your browser is set to ${displayName(primary, 'language')}, but you're in ${displayName(u.country, 'region')}. You may have moved, be travelling, or have family ties to ${displayName(region, 'region')}.`,
                    confidence: 'low',
                    evidence: [`Primary language: ${primary}`, `IP country: ${u.country}`],
                    segments: ['Expat / traveller'],
                });
            }
        }

        // Interests & work
        const devExt = extensions.state.detected.filter(e => e.category === 'devtools');
        const devSignals = [
            ...f.devFonts.map(x => `Programming font installed: ${x}`),
            ...devExt.map(e => `Developer extension: ${e.name}`),
        ];
        if (devSignals.length || f.isLinux) {
            const ev = [...devSignals];
            if (f.isLinux) ev.push('Desktop Linux (about 4% of desktop users)');
            if (fp.a11y.prefersColorScheme === 'Dark') ev.push('Dark mode');
            out.push({
                id: 'developer', category: 'Interests & work',
                claim: devSignals.length ? 'You\'re probably a software developer.' : 'You might work in tech.',
                confidence: devSignals.length >= 2 ? 'high' : devSignals.length === 1 ? 'medium' : 'low',
                evidence: ev, segments: ['Software developer', 'B2B tech decision maker'],
            });
        }
        if (f.adobeFonts.length) {
            out.push({
                id: 'creative', category: 'Interests & work',
                claim: 'You use Adobe Creative Cloud: likely a designer, photographer or other creative.',
                confidence: 'medium', evidence: f.adobeFonts.map(x => `Adobe font installed: ${x}`),
                segments: ['Creative professional'],
            });
        }
        if (f.officeFonts.length && !f.isWindows) {
            out.push({
                id: 'office', category: 'Interests & work',
                claim: 'Microsoft Office is installed: you probably use this machine for work.',
                confidence: 'medium', evidence: f.officeFonts.map(x => `Office font on a non-Windows machine: ${x}`),
                segments: ['Office worker'],
            });
        }
        const gamerSignals: string[] = [];
        if (f.gpu && /(GeForce|RTX|GTX|Radeon RX)/i.test(f.gpu) && (f.isWindows || f.isLinux)) gamerSignals.push(`Gaming graphics card: ${f.gpu}`);
        if (signals.gamepad.id) gamerSignals.push(`Game controller connected: ${signals.gamepad.name ?? signals.gamepad.id}`);
        if (signals.display.refreshHz && signals.display.refreshHz >= 144 && d.formFactor !== 'phone') gamerSignals.push(`${signals.display.refreshHz} Hz display, a gaming-monitor refresh rate`);
        if (signals.pointer.pollingHz && signals.pointer.pollingHz >= 500) gamerSignals.push(`Mouse polling at ${signals.pointer.pollingHz.toLocaleString()} Hz, a gaming mouse`);
        if (gamerSignals.length) {
            out.push({
                id: 'gamer', category: 'Interests & work',
                claim: signals.gamepad.id ? 'You play games, and you have a controller plugged in right now.' : 'You probably play PC games.',
                confidence: gamerSignals.length >= 2 || signals.gamepad.id ? 'high' : 'medium', evidence: gamerSignals, segments: ['PC gamer'],
            });
        }
        if (f.isChromeOS) {
            out.push({
                id: 'chromebook', category: 'Interests & work',
                claim: 'Chromebooks are common in schools: you may be a student or teacher.',
                confidence: 'low', evidence: ['ChromeOS user agent'], segments: ['Education'],
            });
        }

        const wallets = extensions.state.detected.filter(e => e.category === 'wallet');
        if (wallets.length) {
            out.push({
                id: 'crypto', category: 'Interests & work',
                claim: 'You hold cryptocurrency.',
                detail: 'Crypto-wallet users are targeted heavily by scams, fake airdrops and risky investment ads.',
                confidence: 'high', evidence: wallets.map(w => `${w.name}: ${w.evidence}`),
                segments: ['Crypto investor', 'High-risk financial products'],
            });
        }

        const privacySignals: string[] = [];
        if (fp.security.adBlocker) privacySignals.push('Ad or tracker blocker detected');
        if (extensions.state.detected.some(e => e.id === 'brave')) privacySignals.push('Brave browser');
        if (u.doNotTrack === 'Enabled') privacySignals.push('Do Not Track is on');
        if ((navigator as any).globalPrivacyControl) privacySignals.push('Global Privacy Control is on');
        if (f.vpnLikely) privacySignals.push('VPN or proxy');
        if (extensions.state.detected.some(e => e.category === 'password')) privacySignals.push('Password manager');
        if (privacySignals.length) {
            out.push({
                id: 'privacy-minded', category: 'Interests & work',
                claim: 'You care about privacy.',
                detail: 'Unfortunately, privacy tools make you rarer, and rare is easier to pick out of a crowd.',
                confidence: privacySignals.length >= 2 ? 'high' : 'medium', evidence: privacySignals,
                segments: ['Privacy-conscious'],
            });
        }

        // Hardware tells
        const kb = signals.keyboard;
        if (kb.layout) {
            const ev = [kb.source === 'api' ? 'Keyboard layout map, readable by any page in Chromium browsers' : 'Which character each physical key produced while you typed'];
            if (kb.keys.length) ev.push(kb.keys.map(([code, ch]) => `${code} → ${ch}`).join(', '));
            out.push({
                id: 'keyboard', category: 'Languages',
                claim: kb.rare ? `You type on ${kb.layout}. Well under 1% of people do.` : `You type on a ${kb.layout} keyboard${kb.region ? `, the layout used in ${kb.region}` : ''}.`,
                detail: kb.rare ? 'An alternative layout is a strong developer and enthusiast signal, and very rare, so it singles you out.' : (kb.region && f.vpnLikely ? 'Your keyboard doesn\'t change when your VPN does.' : undefined),
                confidence: kb.source === 'api' ? 'high' : 'medium', evidence: ev,
                segments: kb.rare ? ['Power user'] : [],
            });
        }
        const ptr = signals.pointer;
        if (ptr.kind === 'pen') {
            out.push({
                id: 'stylus', category: 'Interests & work',
                claim: 'You\'re using a stylus. People who do are mostly artists, designers and note-takers.',
                confidence: 'high', evidence: ['A pointer event arrived with pointerType "pen"'], segments: ['Creative professional'],
            });
        } else if (ptr.kind === 'trackpad' || ptr.kind === 'mouse') {
            const ev = [...ptr.evidence];
            if (ptr.pollingHz) ev.push(`Pointer reports ${ptr.pollingHz.toLocaleString()} times a second`);
            const macPad = ptr.kind === 'trackpad' && f.isMac;
            out.push({
                id: 'input', category: 'Device', live: true,
                claim: macPad ? 'You\'re scrolling on a MacBook trackpad, or an Apple Magic Trackpad.'
                    : ptr.kind === 'trackpad' ? 'You\'re on a laptop trackpad.'
                    : ptr.pollingHz && ptr.pollingHz >= 500 ? `You use a gaming mouse that reports ${ptr.pollingHz.toLocaleString()} times a second.`
                    : 'You\'re using a mouse with a scroll wheel. On a laptop, that means you\'re at a desk.',
                confidence: 'medium', evidence: ev,
            });
        }
        const disp = signals.display;
        const fancy: string[] = [];
        if (disp.refreshHz && disp.refreshHz >= 100) fancy.push(`${disp.refreshHz} Hz refresh rate (most screens run at 60)`);
        if (disp.hdr) fancy.push('HDR: dynamic-range: high');
        if (disp.gamut !== 'srgb') fancy.push(`Wide colour: ${disp.gamut === 'p3' ? 'Display P3' : 'Rec. 2020'} gamut`);
        if (fancy.length >= 2 || (disp.refreshHz && disp.refreshHz >= 120)) {
            out.push({
                id: 'display', category: 'Device',
                claim: 'Your screen is better than most. High-end displays are another price signal.',
                confidence: 'medium', evidence: fancy, segments: ['Premium tech buyer'],
            });
        }

        // Weather: a standard ad-targeting option.
        if (local.summary.value && !f.vpnLikely) {
            const w = local.weather;
            const seg: string[] = [];
            if (local.wet.value) seg.push('Rainy-day audience');
            if (local.snowy.value || (w.tempC !== null && w.tempC <= 3)) seg.push('Cold-weather audience');
            if (w.tempC !== null && w.tempC >= 28) seg.push('Heatwave audience');
            out.push({
                id: 'weather', category: 'Location',
                claim: `It's ${local.summary.value} where you are${local.daylight.value ? `, and ${local.daylight.value.sentence}` : ''}.`,
                detail: 'Weather targeting is a checkbox in most ad platforms: rain sells food delivery and streaming, cold sells coats, heat sells drinks.',
                confidence: 'medium',
                evidence: [`Weather at ${u.city || 'your IP location'}: ${local.summary.value}`, `Looked up from your IP's coordinates with no permission`],
                segments: seg,
            });
        }

        // Health & accessibility (sensitive)
        if (fp.a11y.prefersReducedMotion) {
            out.push({
                id: 'reduced-motion', category: 'Health & accessibility', sensitive: true,
                claim: 'You may get motion sickness, migraines, or have a vestibular condition.',
                detail: 'Or you just dislike animation. Either way, this is a health-adjacent signal any site can read.',
                confidence: 'low', evidence: ['prefers-reduced-motion: reduce'],
            });
        }
        if (fp.a11y.prefersContrast === 'High' || fp.a11y.forcedColors === 'Active') {
            out.push({
                id: 'contrast', category: 'Health & accessibility', sensitive: true,
                claim: 'You may have low vision.',
                confidence: 'low',
                evidence: [fp.a11y.prefersContrast === 'High' ? 'prefers-contrast: more' : 'forced-colors: active'],
            });
        }
        if (fp.fonts.defaultSize > 16) {
            out.push({
                id: 'big-text', category: 'Health & accessibility', sensitive: true,
                claim: 'You\'ve made your default text bigger. That correlates with low vision and with age.',
                confidence: 'low', evidence: [`Default font size: ${fp.fonts.defaultSize}px (normally 16px)`],
            });
        }

        // Software quirks
        if (u.webdriver) {
            out.push({
                id: 'bot', category: 'Software',
                claim: 'This browser is being driven by automation software.',
                confidence: 'high', evidence: ['navigator.webdriver is true'],
            });
        }
        if (fp.security.incognito) {
            out.push({
                id: 'incognito', category: 'Software',
                claim: 'You\'re in a private window.',
                detail: 'Private mode hides your history from other people using this computer. It doesn\'t hide you from websites.',
                confidence: 'medium', evidence: ['Storage quota is smaller than a normal window\'s'],
            });
        }

        // Visits
        if (fp.history.visitCount > 1) {
            out.push({
                id: 'returning', category: 'Behaviour',
                claim: `This is your ${ordinal(fp.history.visitCount)} visit. Your first was ${fp.history.firstVisit}.`,
                confidence: 'high', evidence: ['Visit history saved in this site\'s local storage'],
            });
        }

        // Live behaviour
        if (t.tabSwitches >= 2) {
            out.push({
                id: 'multitasking', category: 'Behaviour', live: true,
                claim: `You're multitasking: you've left this tab ${t.tabSwitches} times.`,
                confidence: 'high', evidence: [`${formatDuration(t.timeAwayMs)} spent on other tabs or apps`],
            });
        }
        if (t.exitIntents >= 1) {
            out.push({
                id: 'leaving', category: 'Behaviour', live: true,
                claim: 'You\'ve thought about leaving.',
                confidence: 'medium', evidence: [`Your cursor headed for the tab bar ${t.exitIntents} time${t.exitIntents > 1 ? 's' : ''}`],
            });
        }
        const dwell = Object.entries(t.sectionDwellMs).sort((a, b) => b[1] - a[1]);
        if (dwell.length && dwell[0][1] >= 15_000) {
            out.push({
                id: 'attention', category: 'Behaviour', live: true,
                claim: `"${sectionLabel(dwell[0][0])}" holds your attention more than anything else here.`,
                confidence: 'medium',
                evidence: dwell.slice(0, 3).map(([id, ms]) => `${sectionLabel(id)}: ${formatDuration(ms)}`),
            });
        }
        const hesitated = t.hovers.filter(h => !h.clicked && h.ms >= 1500).sort((a, b) => b.ms - a.ms);
        if (hesitated.length) {
            const top = hesitated[0];
            out.push({
                id: 'hesitation', category: 'Behaviour', live: true,
                claim: `You hovered over ${top.label} for ${(top.ms / 1000).toFixed(1)}s but never clicked it.`,
                detail: 'Hover-without-click is what retargeting and A/B-testing tools call hesitation: interest you haven\'t acted on yet.',
                confidence: 'medium',
                evidence: hesitated.slice(0, 4).map(h => `${h.label}: ${(h.ms / 1000).toFixed(1)}s over ${h.count} visit${h.count > 1 ? 's' : ''}`),
            });
        }
        const m = signals.motion;
        if (m.status === 'live' && m.posture) {
            out.push({
                id: 'posture', category: 'Behaviour', live: true,
                claim: `Your phone is ${m.posture}.`,
                detail: m.detail ?? undefined,
                confidence: 'medium', evidence: ['Accelerometer readings, updated every second'],
            });
        }
        if (signals.tabs.count >= 2) {
            out.push({
                id: 'tabs', category: 'Behaviour', live: true,
                claim: `You have this page open in ${signals.tabs.count} tabs.`,
                confidence: 'high', evidence: ['Tabs of the same site can message each other through BroadcastChannel'],
            });
        }

        return out;
    });

    const segments = computed(() => [...new Set(inferences.value.flatMap(i => i.segments || []))]);

    // ---- Narrative ----------------------------------------------------------
    const narrative = computed<string[]>(() => {
        const f = facts.value;
        const u = f.u;
        const d = device.value;
        const t = tracker.state;
        const lines: string[] = [];

        lines.push(`You're on ${d.name}${d.osPhrase}, using ${f.browser}.`);

        if (f.ipOk) {
            if (f.vpnLikely) {
                let s = `Your traffic comes out of ${f.ispName || 'a VPN server'}${u.city ? ` in ${u.city}` : ''}`;
                s += f.tzMismatch && f.jsTz ? `, but your clock is set to ${tzCity(f.jsTz)} time, so that's probably where you really are.` : ', so you\'re hiding your real IP address.';
                lines.push(s);
            } else if (u.city) {
                lines.push(`You're in or near ${[u.city, u.region].filter(Boolean).join(', ')}, online through ${f.ispName || 'your ISP'}.`);
            }
        }

        let when = `It's ${f.timeStr} on a ${f.weekday} where you are`;
        const b = f.battery;
        if (b && !b.charging) when += `, and you're on battery at ${Math.round(b.level)}%`;
        else if (b && b.charging && b.level < 100) when += `, and you're plugged in at ${Math.round(b.level)}%`;
        lines.push(when + '.');
        if (local.summary.value && !f.vpnLikely) {
            const s = local.summary.value;
            const day = local.daylight.value;
            lines.push(`Outside, it's ${s}${day ? `, and ${day.sentence}` : ''}.`);
        }

        const traits: string[] = [];
        const langs = inferences.value.find(i => i.id === 'languages');
        if (langs) traits.push(langs.claim.replace(/^You read /, 'read ').replace(/\.$/, ''));
        for (const id of ['developer', 'creative', 'crypto', 'gamer', 'privacy-minded', 'office']) {
            const inf = inferences.value.find(i => i.id === id);
            if (!inf) continue;
            const phrase = {
                developer: inf.confidence === 'low' ? 'might work in tech' : 'are probably a software developer',
                creative: 'probably work in a creative field',
                crypto: 'hold cryptocurrency',
                gamer: 'probably play PC games',
                'privacy-minded': 'care about privacy',
                office: 'use this machine for work',
            }[id];
            if (phrase) traits.push(phrase);
        }
        if (traits.length) lines.push(`You ${listJoin(traits)}.`);

        const visits = fp.history.visitCount;
        lines.push(visits > 1
            ? `This is your ${ordinal(visits)} visit; you first came here ${fp.history.firstVisit}.`
            : 'This is your first visit, as far as we can tell. We\'ll remember the next one.');

        const elapsed = now.value - t.startedAt;
        const metres = (t.mouseDistancePx / 96) * 0.0254;
        const bits: string[] = [];
        if (t.tabSwitches) bits.push(`left this tab ${t.tabSwitches} time${t.tabSwitches > 1 ? 's' : ''}`);
        if (metres >= 0.5) bits.push(`moved your cursor ${metres.toFixed(1)} metres`);
        if (t.maxScrollPct) bits.push(`scrolled through ${t.maxScrollPct}% of this page`);
        if (bits.length && elapsed > 20_000) lines.push(`In the ${formatDuration(elapsed)} since you arrived, you've ${listJoin(bits)}.`);

        return lines;
    });

    // ---- Exposures, strengths, score ----------------------------------------
    const exposures = computed<Exposure[]>(() => {
        const f = facts.value;
        const u = f.u;
        const ex: Exposure[] = [];

        if (f.ipOk && !f.vpnLikely) {
            ex.push({
                id: 'ip', severity: 'high', title: 'Your real IP address and rough location are visible',
                detail: `Every site you visit sees ${u.ipAddress}${u.city ? `, which puts you near ${u.city}` : ''}. Your ISP can also see every site you visit.`,
                fix: 'Use a reputable paid VPN, Tor Browser, or iCloud Private Relay (Safari with iCloud+). Avoid free VPNs: many make money by selling your traffic data.',
            });
        }
        if (f.vpnLikely && f.tzMismatch) {
            ex.push({
                id: 'tz-leak', severity: 'high', title: 'Your time zone gives away your VPN',
                detail: `Your IP says ${f.ipTz}, your clock says ${f.jsTz}. Sites use this mismatch to spot VPN users and estimate where they really are.`,
                fix: 'Tor Browser and Mullvad Browser report UTC to every site. In Firefox, turning on privacy.resistFingerprinting does the same. Or set your system time zone to match your VPN location.',
            });
        }
        if (f.rtcVerdict === 'mismatch') {
            ex.push({
                id: 'webrtc', severity: 'high', title: 'WebRTC leaks your real IP past your VPN or proxy',
                detail: `HTTP requests come from ${u.ipAddress}, but WebRTC revealed ${rtc.state.publicIPs.join(', ')}.`,
                fix: 'Turn on your VPN app\'s leak protection and kill switch. In uBlock Origin\'s settings, tick "Prevent WebRTC from leaking local IP addresses". In Firefox you can set media.peerconnection.enabled to false in about:config.',
            });
        }
        if (rtc.state.exposedLocalIPs.length) {
            ex.push({
                id: 'local-ip', severity: 'medium', title: 'Your local network address is exposed',
                detail: `WebRTC revealed ${rtc.state.exposedLocalIPs.join(', ')}, which helps tell apart devices on the same network.`,
                fix: 'Update your browser. Modern browsers hide local addresses behind random .local names unless something (an extension, a policy, or camera/mic permission) turns that off.',
            });
        }
        if (fp.canvasFingerprint.supported || fp.audioFingerprint.supported) {
            ex.push({
                id: 'canvas', severity: 'medium', title: 'Your graphics and audio stack produce a stable ID',
                detail: 'Drawing the same hidden image and sound gives slightly different results on every machine. Trackers hash those results into an ID that survives clearing cookies and private browsing.',
                fix: 'Brave adds random noise to these readouts for each site. Tor Browser, Mullvad Browser and Firefox with resistFingerprinting standardize them so everyone looks alike.',
            });
        }
        if (!f.gpuMasked && f.gpu) {
            ex.push({
                id: 'gpu', severity: 'medium', title: 'Your exact graphics hardware is readable',
                detail: `WebGL reports "${f.gpu}". Combined with screen size, that often pins down the exact device model.`,
                fix: 'Safari, Brave, and Firefox with resistFingerprinting hide or generalize this. Chrome and Edge expose it to every site.',
            });
        }
        const telling = [...f.devFonts, ...f.adobeFonts, ...(f.isWindows ? [] : f.officeFonts)];
        if (telling.length) {
            ex.push({
                id: 'fonts', severity: 'medium', title: 'Your installed fonts reveal what software you use',
                detail: `We found ${listJoin(telling.slice(0, 6))}${telling.length > 6 ? ' and more' : ''}. Those come from specific apps, and narrow down who you are.`,
                fix: 'Firefox with resistFingerprinting, Tor Browser and Brave limit which fonts a page can detect. Uninstall font packs you no longer need.',
            });
        } else if (f.fontsFound.length) {
            ex.push({
                id: 'fonts', severity: 'low', title: 'Your installed fonts reveal your operating system',
                detail: `${f.fontsFound.length} of the fonts we tested are installed. That's enough to tell your OS and version apart.`,
                fix: 'Firefox with resistFingerprinting, Tor Browser and Brave limit font detection.',
            });
        }
        if (!fp.security.adBlocker) {
            ex.push({
                id: 'blocker', severity: 'medium', title: 'No tracker blocker detected',
                detail: 'Without one, the average news site loads dozens of third-party trackers that collect what this page collects, and share it.',
                fix: 'Install uBlock Origin (it works best in Firefox), or switch to Brave, which blocks trackers by default.',
            });
        }
        const visibleExt = extensions.state.detected.filter(e => e.category !== 'browser');
        if (visibleExt.length) {
            ex.push({
                id: 'extensions', severity: visibleExt.length >= 2 ? 'medium' : 'low', title: 'Websites can see your extensions',
                detail: `This page spotted ${listJoin(visibleExt.map(e => e.name))}. Each one adds to your fingerprint and says something about you.`,
                fix: 'Remove extensions you don\'t use. In Chrome, set each extension\'s "Site access" to "On click" so it can\'t inject into every page.',
            });
        }
        if (f.ch.available && (f.ch.platformVersion || f.ch.model)) {
            ex.push({
                id: 'client-hints', severity: 'low', title: 'Your browser volunteers your exact OS version and device model',
                detail: `Client hints report platform version ${f.ch.platformVersion || 'n/a'}${f.ch.model ? `, model "${f.ch.model}"` : ''}${f.ch.architecture ? `, ${f.ch.architecture} CPU` : ''}.`,
                fix: 'Firefox and Safari don\'t support these high-detail client hints, and Brave limits them.',
            });
        }
        if (f.battery) {
            ex.push({
                id: 'battery', severity: 'low', title: 'Your battery level is readable',
                detail: 'Battery level and charging state change slowly, so they can link two visits made minutes apart, even across sites.',
                fix: 'Firefox and Safari removed the Battery API years ago. Chromium browsers still expose it.',
            });
        }
        if (f.languages.length > 1) {
            ex.push({
                id: 'languages', severity: 'low', title: 'Your language list narrows you down',
                detail: `"${f.languages.join(', ')}" is a much rarer combination than a single language.`,
                fix: 'Keep only the languages you need in your browser\'s language settings.',
            });
        }
        const granted = (Object.entries(fp.permissions) as Array<[string, string]>).filter(([, v]) => v === 'granted').map(([k]) => k);
        if (granted.length) {
            ex.push({
                id: 'permissions', severity: 'medium', title: `You've given this site access to: ${granted.join(', ')}`,
                detail: 'Permissions persist. The site can use them on every future visit, often without asking again.',
                fix: 'Click the site-info icon next to the address bar and reset permissions. Prefer "Allow this time" when your browser offers it.',
            });
        }
        if (fp.history.visitCount > 1) {
            ex.push({
                id: 'storage', severity: 'low', title: 'This site remembers your previous visits',
                detail: `We've stored a visit counter in local storage. You've been here ${fp.history.visitCount} times.`,
                fix: 'Firefox and Brave partition storage per site, which stops cross-site tracking. Set your browser to clear site data on exit, or use container tabs. Fingerprinting survives all of this.',
            });
        }
        if (signals.keyboard.source === 'api') {
            ex.push({
                id: 'keyboard', severity: 'low', title: 'Your keyboard layout is readable',
                detail: `Any page can ask for your layout map without a prompt. Yours is ${signals.keyboard.layout}, which points to ${signals.keyboard.region || 'a small group of users'}.`,
                fix: 'Firefox and Safari don\'t offer the Keyboard Map API. In Chromium browsers there is no switch for it.',
            });
        }
        if (signals.motion.status === 'live' && !signals.motion.asked) {
            ex.push({
                id: 'motion', severity: 'medium', title: 'Your motion sensors are readable without asking',
                detail: 'This page knows how you\'re holding your phone and whether you\'re walking. Motion data has also been shown to leak what you type and to identify individual phones.',
                fix: 'Chrome on Android: Settings → Site settings → Motion sensors → "Don\'t allow sites to use motion sensors".',
            });
        }
        if (u.doNotTrack === 'Enabled') {
            ex.push({
                id: 'dnt', severity: 'low', title: 'Do Not Track is on, and ignored',
                detail: 'Almost no site honours Do Not Track, and having it on makes your browser slightly more distinctive.',
                fix: 'Global Privacy Control (GPC) carries legal weight in several US states and the EU. Brave, DuckDuckGo and Firefox can send it.',
            });
        }
        return ex;
    });

    const strengths = computed<Strength[]>(() => {
        const f = facts.value;
        const s: Strength[] = [];
        if (f.vpnLikely && !f.tzMismatch && f.rtcVerdict !== 'mismatch') s.push({ id: 'vpn', title: 'VPN or proxy in use, with no leaks found', detail: 'Your real IP stayed hidden in our tests.' });
        if (fp.security.adBlocker) s.push({ id: 'blocker', title: 'Tracker blocker on', detail: 'Most third-party tracking scripts never load for you.' });
        if (f.gpuMasked) s.push({ id: 'gpu', title: 'Graphics hardware hidden', detail: 'Your browser doesn\'t reveal your GPU model.' });
        if (!f.battery) s.push({ id: 'battery', title: 'Battery status hidden', detail: 'Your browser doesn\'t expose the Battery API.' });
        if (!f.ch.available) s.push({ id: 'hints', title: 'No high-detail client hints', detail: 'Your browser doesn\'t volunteer your exact OS version or model.' });
        if ((navigator as any).globalPrivacyControl) s.push({ id: 'gpc', title: 'Global Privacy Control is on', detail: 'In some places, sites are legally required to honour it.' });
        if (rtc.state.status === 'done' && !rtc.state.publicIPs.length) s.push({ id: 'webrtc', title: 'WebRTC address lookups blocked', detail: 'Pages can\'t use WebRTC to find your IP.' });
        return s;
    });

    const score = computed(() => {
        const penalty = exposures.value.reduce((sum, e) => sum + (e.severity === 'high' ? 15 : e.severity === 'medium' ? 8 : 3), 0);
        const value = Math.max(5, Math.min(100, 100 - penalty));
        const grade = value >= 80 ? 'Hard to track' : value >= 60 ? 'Somewhat exposed' : value >= 40 ? 'Easy to track' : 'Wide open';
        return { value, grade };
    });

    return { facts, device, inferences, segments, narrative, exposures, strengths, score };
}
