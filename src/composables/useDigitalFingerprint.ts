import { ref, reactive, readonly } from 'vue';
import type {
    UserInfo,
    UserAgentData,
    PermissionsState,
    ApiSupportState,
    SensorsState,
    StorageInfoState,
    MediaCapabilitiesState,
    PerformanceMetricsState,
    SecurityFeaturesState,
    FontInfoState,
    AccessibilityFeaturesState,
    HistoryState,
} from '../types';
import { logEvent } from './useBehaviorTracker';
import type { ProbeKey } from '../entropy';

// Add new types
interface CanvasFingerprintState {
    fingerprint: string | null;
    supported: boolean;
}

interface AudioFingerprintState {
    fingerprint: string | null;
    supported: boolean;
}

interface WebGLFingerprintState {
    vendor: string | null;
    renderer: string | null;
    version: string | null;
    shadingLanguageVersion: string | null;
    maxTextureSize: number | null;
    maxViewportDims: any;
    maxAnisotropy: number | null;
    extensions: string[] | null;
    parameters: Record<string, any>;
    supported: boolean;
}

interface MediaDevicesState {
    audioInputs: number;
    audioOutputs: number;
    videoInputs: number;
    deviceIds: string[];
    available: boolean;
    error?: string;
}

interface TimezoneInfoState {
    timezoneOffset: number;
    timezone: string;
    timezoneAbbr: string;
}

interface SpeechVoicesState {
    count: number;
    voices: Array<{
        name: string;
        lang: string;
        default: boolean;
        localService: boolean;
    }>;
    available: boolean;
}

interface FingerprintState {
    hash: string | null;
    components: Record<string, any>;
}

export interface ClientHintsState {
    available: boolean;
    model: string | null;
    platform: string | null;
    platformVersion: string | null;
    architecture: string | null;
    bitness: string | null;
    fullVersion: string | null;
    formFactors: string[] | null;
}

interface PluginInfo {
    name: string;
    filename: string;
    description: string;
    version?: string;
}

// JSON.stringify with object keys sorted at every level, so the hash is stable.
const stableStringify = (value: any): string => {
    if (value === null || typeof value !== 'object') return JSON.stringify(value) ?? 'null';
    if (Array.isArray(value)) return '[' + value.map(stableStringify).join(',') + ']';
    const keys = Object.keys(value).sort();
    return '{' + keys.map(k => JSON.stringify(k) + ':' + stableStringify(value[k])).join(',') + '}';
};

// Helper function to format bytes
const formatBytes = (bytes: number, decimals = 2): string => {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const dm = decimals < 0 ? 0 : decimals;
    const sizes = ['Bytes', 'KB', 'MB', 'GB', 'TB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(dm)) + ' ' + sizes[i];
};

let instance: ReturnType<typeof createDigitalFingerprint> | null = null;

// One shared instance: several components read this data, and collection should run once.
export function useDigitalFingerprint() {
    if (!instance) instance = createDigitalFingerprint();
    return instance;
}

function createDigitalFingerprint() {
    const isLoading = ref(true);
    const ipError = ref<string | null>(null);

    const userInfo = reactive<UserInfo>({
        ipAddress: undefined, city: undefined, region: undefined, country: undefined,
        latitude: undefined, longitude: undefined, isp: undefined, ipTimezone: undefined,
        userAgent: typeof navigator !== 'undefined' ? navigator.userAgent : 'N/A',
        browserNameVersion: 'N/A', osNameVersion: 'N/A',
        isMobile: false, platform: typeof navigator !== 'undefined' ? navigator.platform : 'N/A',
        vendor: typeof navigator !== 'undefined' ? navigator.vendor : 'N/A',
        language: typeof navigator !== 'undefined' ? navigator.language : 'N/A',
        languages: typeof navigator !== 'undefined' && navigator.languages ? navigator.languages.join(', ') : 'N/A',
        screenWidth: typeof screen !== 'undefined' ? screen.width : 0,
        screenHeight: typeof screen !== 'undefined' ? screen.height : 0,
        availScreenWidth: typeof screen !== 'undefined' ? screen.availWidth : 0,
        availScreenHeight: typeof screen !== 'undefined' ? screen.availHeight : 0,
        windowInnerWidth: typeof window !== 'undefined' ? window.innerWidth : 0,
        windowInnerHeight: typeof window !== 'undefined' ? window.innerHeight : 0,
        colorDepth: typeof screen !== 'undefined' ? screen.colorDepth : 0,
        pixelDepth: typeof screen !== 'undefined' ? screen.pixelDepth : 0,
        devicePixelRatio: typeof window !== 'undefined' ? window.devicePixelRatio : 1,
        screenOrientation: typeof screen !== 'undefined' && screen.orientation ? screen.orientation.type : 'N/A',
        cpuCores: typeof navigator !== 'undefined' && navigator.hardwareConcurrency ? navigator.hardwareConcurrency : 'N/A',
        deviceMemory: typeof navigator !== 'undefined' && (navigator as any).deviceMemory ? (navigator as any).deviceMemory : 'N/A',
        maxTouchPoints: typeof navigator !== 'undefined' && navigator.maxTouchPoints ? navigator.maxTouchPoints : 0,
        isOnline: typeof navigator !== 'undefined' ? navigator.onLine : true,
        connectionType: typeof navigator !== 'undefined' && (navigator as any).connection ? (navigator as any).connection.type : 'N/A',
        effectiveConnectionType: typeof navigator !== 'undefined' && (navigator as any).connection ? (navigator as any).connection.effectiveType : 'N/A',
        downlink: typeof navigator !== 'undefined' && (navigator as any).connection ? (navigator as any).connection.downlink : 'N/A',
        rtt: typeof navigator !== 'undefined' && (navigator as any).connection ? (navigator as any).connection.rtt : 'N/A',
        saveData: typeof navigator !== 'undefined' && (navigator as any).connection ? (navigator as any).connection.saveData : false,
        cookiesEnabled: typeof navigator !== 'undefined' ? navigator.cookieEnabled : false,
        doNotTrack: typeof navigator !== 'undefined' && navigator.doNotTrack ? (navigator.doNotTrack === '1' ? 'Enabled' : (navigator.doNotTrack === '0' ? 'Disabled' : 'Unspecified')) : 'Unspecified',
        pdfViewerEnabled: typeof navigator !== 'undefined' && (navigator as any).pdfViewerEnabled ? (navigator as any).pdfViewerEnabled : 'N/A',
        webdriver: typeof navigator !== 'undefined' && (navigator as any).webdriver ? (navigator as any).webdriver : false,
        javaEnabled: typeof navigator !== 'undefined' && typeof navigator.javaEnabled === 'function' ? navigator.javaEnabled() : false,
        localDateTime: new Date().toLocaleString(),
        utcDateTime: new Date().toUTCString(),
        timezoneOffset: new Date().getTimezoneOffset(),
        battery: null,
    });

    const permissions = reactive<PermissionsState>({
        geolocation: 'Unknown', notifications: 'Unknown', camera: 'Unknown', microphone: 'Unknown'
    });

    const apiSupport = reactive<ApiSupportState>({
        pushApi: typeof window !== 'undefined' && 'PushManager' in window,
        bluetooth: typeof navigator !== 'undefined' && 'bluetooth' in navigator,
        webShare: typeof navigator !== 'undefined' && 'share' in navigator,
        webUsb: typeof navigator !== 'undefined' && 'usb' in navigator,
        webRTC: typeof window !== 'undefined' && 'RTCPeerConnection' in window,
        webSpeech: typeof window !== 'undefined' && ('SpeechRecognition' in window || 'webkitSpeechRecognition' in window),
    });

    const sensors = reactive<SensorsState>({
        available: typeof window !== 'undefined' && ('DeviceMotionEvent' in window || 'DeviceOrientationEvent' in window),
        accelerometer: typeof window !== 'undefined' && 'DeviceMotionEvent' in window,
        gyroscope: typeof window !== 'undefined' && 'DeviceMotionEvent' in window,
        magnetometer: typeof window !== 'undefined' && 'DeviceOrientationEvent' in window,
        ambientLight: typeof window !== 'undefined' && 'AmbientLightSensor' in window,
        deviceOrientation: typeof window !== 'undefined' && 'DeviceOrientationEvent' in window,
        liveData: null
    });

    const storageInfo = reactive<StorageInfoState>({
        localStorage: typeof localStorage !== 'undefined' ? 'Available' : 'Not Available',
        sessionStorage: typeof sessionStorage !== 'undefined' ? 'Available' : 'Not Available',
        indexedDB: typeof window !== 'undefined' && 'indexedDB' in window,
        cacheAPI: typeof window !== 'undefined' && 'caches' in window,
        usage: 'Checking...', quota: 'Checking...', persistentStorage: 'Checking...'
    });

    const media = reactive<MediaCapabilitiesState>({
        webgl: 'Checking...', webgl2: 'Checking...',
        canvas: typeof document !== 'undefined' && !!document.createElement('canvas').getContext,
        audio: typeof window !== 'undefined' && (!!(window as any).AudioContext || !!(window as any).webkitAudioContext),
        videoFormats: 'Checking...', audioFormats: 'Checking...',
        webrtc: typeof window !== 'undefined' && 'RTCPeerConnection' in window,
        gpuInfo: null
    });

    const performanceMetrics = reactive<PerformanceMetricsState>({
        pageLoadTime: 0, domContentLoaded: 0, firstPaint: 0, firstContentfulPaint: 0, resources: []
    });

    const security = reactive<SecurityFeaturesState>({
        isHttps: typeof window !== 'undefined' && window.location.protocol === 'https:',
        csp: null, coop: null, referrerPolicy: null,
        thirdPartyCookies: true, incognito: false, adBlocker: false
    });

    const fonts = reactive<FontInfoState>({
        systemFont: 'Checking...', defaultSize: 0, smoothing: 'Checking...', available: {}
    });

    const a11y = reactive<AccessibilityFeaturesState>({
        prefersReducedMotion: false, prefersColorScheme: 'No Preference',
        prefersContrast: 'No Preference', forcedColors: 'None',
        screenReader: false, keyboardNav: false
    });

    const history = reactive<HistoryState>({
        firstVisit: 'First visit', lastVisit: 'N/A', visitCount: 1,
        referrer: typeof document !== 'undefined' ? document.referrer : '',
        navigationType: 'N/A', sessionDuration: '0:00', sessionStart: Date.now(),
        ready: false, previousVisitAt: null, restoredFrom: null,
    });

    // Which of the loading screen's probes have finished, so it can show real progress.
    const probes = reactive<Record<ProbeKey, boolean>>({
        screen: false, network: false, canvas: false, audio: false, webgl: false, fonts: false,
    });

    // New enhanced fingerprinting states
    const canvasFingerprint = reactive<CanvasFingerprintState>({
        fingerprint: null,
        supported: false
    });

    const audioFingerprint = reactive<AudioFingerprintState>({
        fingerprint: null,
        supported: false
    });

    const webglFingerprint = reactive<WebGLFingerprintState>({
        vendor: null,
        renderer: null,
        version: null,
        shadingLanguageVersion: null,
        maxTextureSize: null,
        maxViewportDims: null,
        maxAnisotropy: null,
        extensions: null,
        parameters: {},
        supported: false
    });

    const mediaDevices = reactive<MediaDevicesState>({
        audioInputs: 0,
        audioOutputs: 0,
        videoInputs: 0,
        deviceIds: [],
        available: false
    });

    const timezoneInfo = reactive<TimezoneInfoState>({
        timezoneOffset: new Date().getTimezoneOffset(),
        timezone: 'Unknown',
        timezoneAbbr: 'Unknown'
    });

    const speechVoices = reactive<SpeechVoicesState>({
        count: 0,
        voices: [],
        available: false
    });

    const localIPs = ref<string[]>([]);

    const clientHints = reactive<ClientHintsState>({
        available: false, model: null, platform: null, platformVersion: null,
        architecture: null, bitness: null, fullVersion: null, formFactors: null
    });

    // High-entropy client hints: Chrome hands these to any script that asks, no prompt.
    const getClientHints = async (): Promise<void> => {
        const uad = (navigator as any).userAgentData;
        if (!uad?.getHighEntropyValues) return;
        try {
            const v = await uad.getHighEntropyValues([
                'model', 'platformVersion', 'architecture', 'bitness', 'uaFullVersion', 'fullVersionList', 'formFactors'
            ]);
            clientHints.model = v.model || null;
            clientHints.platform = v.platform || null;
            clientHints.platformVersion = v.platformVersion || null;
            clientHints.architecture = v.architecture || null;
            clientHints.bitness = v.bitness || null;
            const full = (v.fullVersionList || []).find((b: any) => !/Not.?A.?Brand|Chromium/i.test(b.brand));
            clientHints.fullVersion = full ? `${full.brand} ${full.version}` : (v.uaFullVersion || null);
            clientHints.formFactors = Array.isArray(v.formFactors) ? v.formFactors : null;
            clientHints.available = true;
        } catch (e) {
            clientHints.available = false;
        }
    };

    const fingerprint = reactive<FingerprintState>({
        hash: null,
        components: {}
    });

    const plugins = ref<PluginInfo[]>([]);

    // Enhanced Canvas Fingerprinting
    const getCanvasFingerprint = (): string => {
        if (typeof document === 'undefined') return 'N/A';
        try {
            const canvas = document.createElement('canvas');
            const ctx = canvas.getContext('2d');
            if (!ctx) return 'N/A';
            
            canvas.width = 280;
            canvas.height = 60;
            
            // Draw complex shapes and text
            ctx.fillStyle = '#f60';
            ctx.fillRect(125, 1, 62, 20);
            ctx.fillStyle = '#069';
            ctx.font = '11pt no-real-font-123';
            ctx.fillText('Canvas fingerprint cwm4n8t5i3n9', 2, 15);
            ctx.fillStyle = 'rgba(102, 204, 0, 0.7)';
            ctx.fillText('🚀 𝓤𝓷𝓲𝓬𝓸𝓭𝓮', 4, 45);
            
            // Add more complexity
            ctx.globalCompositeOperation = 'multiply';
            ctx.fillStyle = 'rgb(255,0,255)';
            ctx.beginPath();
            ctx.arc(50, 50, 50, 0, Math.PI * 2, true);
            ctx.closePath();
            ctx.fill();
            
            // Create gradient
            const gradient = ctx.createLinearGradient(0, 0, canvas.width, canvas.height);
            gradient.addColorStop(0, 'red');
            gradient.addColorStop(0.5, 'green');
            gradient.addColorStop(1, 'blue');
            ctx.fillStyle = gradient;
            ctx.fillRect(0, 0, 50, 50);
            
            canvasFingerprint.supported = true;
            return canvas.toDataURL();
        } catch (e) {
            canvasFingerprint.supported = false;
            return 'Error';
        }
    };

    // Audio fingerprinting: render a fixed signal offline. The tiny floating-point
    // differences in each browser/OS audio stack make the sum a stable identifier.
    const getAudioFingerprint = async (): Promise<string> => {
        if (typeof window === 'undefined') return 'N/A';
        const Offline = (window as any).OfflineAudioContext || (window as any).webkitOfflineAudioContext;
        if (!Offline) {
            audioFingerprint.supported = false;
            return 'Not supported';
        }
        try {
            const context = new Offline(1, 5000, 44100);
            const oscillator = context.createOscillator();
            oscillator.type = 'triangle';
            oscillator.frequency.value = 10000;
            const compressor = context.createDynamicsCompressor();
            compressor.threshold.value = -50;
            compressor.knee.value = 40;
            compressor.ratio.value = 12;
            compressor.attack.value = 0;
            compressor.release.value = 0.25;
            oscillator.connect(compressor);
            compressor.connect(context.destination);
            oscillator.start(0);

            const rendered = new Promise<AudioBuffer>((resolve, reject) => {
                context.oncomplete = (e: any) => resolve(e.renderedBuffer);
                const p = context.startRendering();
                if (p && typeof p.catch === 'function') p.catch(reject);
            });
            const timeout = new Promise<null>(resolve => setTimeout(() => resolve(null), 1500));
            const buffer = await Promise.race([rendered, timeout]);
            if (!buffer) {
                audioFingerprint.supported = false;
                return 'Timeout';
            }
            const data = buffer.getChannelData(0);
            let sum = 0;
            for (let i = 4500; i < 5000; i++) sum += Math.abs(data[i]);
            audioFingerprint.supported = true;
            return sum.toString();
        } catch (e) {
            audioFingerprint.supported = false;
            return 'Error';
        }
    };

    // Enhanced WebGL Fingerprinting
    const getWebGLFingerprint = (): void => {
        if (typeof document === 'undefined') return;
        
        try {
            const canvas = document.createElement('canvas');
            const gl = canvas.getContext('webgl') || canvas.getContext('experimental-webgl');
            if (!gl || !(gl instanceof WebGLRenderingContext)) {
                webglFingerprint.supported = false;
                return;
            }
            
            const debugInfo = gl.getExtension('WEBGL_debug_renderer_info');
            
            webglFingerprint.vendor = gl.getParameter(debugInfo ? debugInfo.UNMASKED_VENDOR_WEBGL : gl.VENDOR);
            webglFingerprint.renderer = gl.getParameter(debugInfo ? debugInfo.UNMASKED_RENDERER_WEBGL : gl.RENDERER);
            webglFingerprint.version = gl.getParameter(gl.VERSION);
            webglFingerprint.shadingLanguageVersion = gl.getParameter(gl.SHADING_LANGUAGE_VERSION);
            webglFingerprint.maxTextureSize = gl.getParameter(gl.MAX_TEXTURE_SIZE);
            webglFingerprint.maxViewportDims = gl.getParameter(gl.MAX_VIEWPORT_DIMS);
            
            const ext = gl.getExtension('EXT_texture_filter_anisotropic') || 
                       gl.getExtension('WEBKIT_EXT_texture_filter_anisotropic') || 
                       gl.getExtension('MOZ_EXT_texture_filter_anisotropic');
            if (ext) {
                webglFingerprint.maxAnisotropy = gl.getParameter(ext.MAX_TEXTURE_MAX_ANISOTROPY_EXT);
            }
            
            webglFingerprint.extensions = gl.getSupportedExtensions() || [];
            
            const parameters = [
                'MAX_COMBINED_TEXTURE_IMAGE_UNITS',
                'MAX_CUBE_MAP_TEXTURE_SIZE',
                'MAX_FRAGMENT_UNIFORM_VECTORS',
                'MAX_RENDERBUFFER_SIZE',
                'MAX_TEXTURE_IMAGE_UNITS',
                'MAX_VARYING_VECTORS',
                'MAX_VERTEX_ATTRIBS',
                'MAX_VERTEX_TEXTURE_IMAGE_UNITS',
                'MAX_VERTEX_UNIFORM_VECTORS'
            ];
            
            webglFingerprint.parameters = parameters.reduce((acc, param) => {
                const glParam = (gl as any)[param];
                if (glParam !== undefined) {
                    acc[param] = gl.getParameter(glParam);
                }
                return acc;
            }, {} as any);
            
            webglFingerprint.supported = true;
            
            // Update the existing media.gpuInfo with the enhanced info
            if (debugInfo) {
                media.gpuInfo = `${webglFingerprint.vendor} - ${webglFingerprint.renderer}`;
            }
        } catch (e) {
            webglFingerprint.supported = false;
        }
    };

    // Comprehensive Font Detection
    const isFontAvailable = (font: string): boolean => {
        if (typeof document === 'undefined') return false;
        const baseFonts = ['monospace', 'sans-serif', 'serif'];
        const testString = 'mmmmmmmmmmlli';
        const testSize = '72px';
        const h = document.createElement('span');
        h.style.fontSize = testSize;
        h.style.fontFamily = baseFonts[0];
        h.innerHTML = testString;
        h.style.position = 'absolute';
        h.style.left = '-9999px';
        h.style.top = '-9999px';
        document.body.appendChild(h);
        const defaultWidth = h.offsetWidth;
        const defaultHeight = h.offsetHeight;
        for (const baseFont of baseFonts) {
            h.style.fontFamily = `"${font}", ${baseFont}`;
            if (h.offsetWidth !== defaultWidth || h.offsetHeight !== defaultHeight) {
                document.body.removeChild(h);
                return true;
            }
        }
        document.body.removeChild(h);
        return false;
    };

    const detectFonts = (): Record<string, boolean> => {
        const fontList = [
            // Windows fonts
            'Arial', 'Arial Black', 'Arial Narrow', 'Book Antiqua', 'Bookman Old Style',
            'Calibri', 'Cambria', 'Cambria Math', 'Century', 'Century Gothic', 'Century Schoolbook',
            'Comic Sans MS', 'Consolas', 'Courier', 'Courier New', 'Garamond', 'Georgia',
            'Helvetica', 'Impact', 'Lucida Console', 'Lucida Sans Unicode', 'Microsoft Sans Serif',
            'Monaco', 'Monotype Corsiva', 'MS Gothic', 'MS PGothic', 'MS Reference Sans Serif',
            'MS Sans Serif', 'MS Serif', 'Palatino Linotype', 'Segoe Print', 'Segoe Script',
            'Segoe UI', 'Segoe UI Light', 'Segoe UI Semibold', 'Segoe UI Symbol', 'Tahoma',
            'Times', 'Times New Roman', 'Trebuchet MS', 'Verdana', 'Wingdings',
            // macOS fonts
            'American Typewriter', 'Andale Mono', 'Apple Chancery', 'Apple Color Emoji',
            'Apple SD Gothic Neo', 'Avenir', 'Avenir Next', 'Baskerville', 'Big Caslon',
            'Brush Script MT', 'Chalkboard', 'Chalkduster', 'Cochin', 'Copperplate',
            'Didot', 'Futura', 'Geneva', 'Gill Sans', 'Helvetica Neue', 'Herculanum',
            'Hoefler Text', 'Lucida Grande', 'Marker Felt', 'Menlo', 'Optima',
            'Papyrus', 'Phosphate', 'Rockwell', 'Savoye LET', 'SignPainter', 'Skia',
            'Snell Roundhand', 'Zapfino',
            // Linux fonts
            'Bitstream Vera Sans Mono', 'DejaVu Sans', 'DejaVu Sans Mono', 'DejaVu Serif',
            'Liberation Mono', 'Liberation Sans', 'Liberation Serif', 'Nimbus Mono L',
            'Nimbus Roman No9 L', 'Nimbus Sans L', 'Ubuntu', 'Ubuntu Mono',
            // Developer fonts
            'Fira Code', 'JetBrains Mono', 'Cascadia Code', 'Cascadia Mono', 'Source Code Pro',
            'Hack', 'Inconsolata', 'SF Mono', 'IBM Plex Mono', 'Roboto Mono', 'Victor Mono',
            // Adobe Creative Cloud fonts
            'Myriad Pro', 'Minion Pro', 'Adobe Garamond Pro', 'Adobe Caslon Pro', 'Trajan Pro',
            'Brush Script Std', 'Lithos Pro',
            // Microsoft Office fonts (notable when found on macOS or Linux)
            'Aptos', 'Candara', 'Corbel', 'Constantia'
        ];
        
        const availableFonts: Record<string, boolean> = {};
        for (const font of fontList) {
            availableFonts[font] = isFontAvailable(font);
        }
        return availableFonts;
    };

    // Timezone from JavaScript
    const getTimezoneInfo = (): void => {
        try {
            const date = new Date();
            timezoneInfo.timezoneOffset = date.getTimezoneOffset();
            if (typeof Intl !== 'undefined' && Intl.DateTimeFormat) {
                timezoneInfo.timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Unknown';
            }
            timezoneInfo.timezoneAbbr = date.toString().match(/\(([A-Za-z\s].*)\)/)?.[1] || 'Unknown';
        } catch (e) {
            console.warn('Error getting timezone info:', e);
        }
    };

    // Media Devices Enumeration
    const getMediaDevices = async (): Promise<void> => {
        if (!navigator.mediaDevices?.enumerateDevices) {
            mediaDevices.available = false;
            return;
        }
        
        try {
            const devices = await navigator.mediaDevices.enumerateDevices();
            mediaDevices.audioInputs = devices.filter(d => d.kind === 'audioinput').length;
            mediaDevices.audioOutputs = devices.filter(d => d.kind === 'audiooutput').length;
            mediaDevices.videoInputs = devices.filter(d => d.kind === 'videoinput').length;
            mediaDevices.deviceIds = devices
                .map(d => d.deviceId)
                .filter(id => id && id !== 'default' && id !== 'communications');
            mediaDevices.available = true;
        } catch (e) {
            mediaDevices.error = 'Permission denied or error';
            mediaDevices.available = false;
        }
    };

    // WebRTC Local IP Detection
    const getLocalIPs = async (): Promise<string[]> => {
        if (!window.RTCPeerConnection) return [];
        
        const ips = new Set<string>();
        let pc: RTCPeerConnection;
        try {
            // Throws NotAllowedError where WebRTC is disabled (e.g. Brave Tor windows)
            pc = new RTCPeerConnection({ iceServers: [] });
            pc.createDataChannel('');
        } catch {
            return [];
        }
        
        return new Promise((resolve) => {
            pc.onicecandidate = (e) => {
                if (!e.candidate) {
                    pc.close();
                    resolve(Array.from(ips));
                    return;
                }
                
                const regex = /([0-9]{1,3}\.){3}[0-9]{1,3}/g;
                const matches = e.candidate.candidate.match(regex);
                if (matches) {
                    matches.forEach(ip => ips.add(ip));
                }
            };
            
            pc.createOffer()
                .then(offer => pc.setLocalDescription(offer))
                .catch(() => resolve([]));
            
            setTimeout(() => {
                pc.close();
                resolve(Array.from(ips));
            }, 1000);
        });
    };

    // Enhanced User Agent Parsing
    const parseUserAgent = (ua: string): { browser: string; os: string } => {
        const browserRegex = /(Chrome|Safari|Firefox|Edge|Opera|Brave|Vivaldi)\/(\S+)/;
        const osRegex = /(Windows NT|Mac OS X|Linux|Android|iOS)[\s\/]?([\d._]+)?/;
        
        const browserMatch = ua.match(browserRegex);
        const osMatch = ua.match(osRegex);
        
        return {
            browser: browserMatch ? `${browserMatch[1]} ${browserMatch[2]}` : 'Unknown',
            os: osMatch ? `${osMatch[1]} ${osMatch[2] || ''}`.trim() : 'Unknown'
        };
    };

    // Speech Synthesis Voices
    const getSpeechVoices = async (): Promise<void> => {
        if (!window.speechSynthesis) {
            speechVoices.available = false;
            return;
        }
        
        return new Promise((resolve) => {
            const getVoices = () => {
                const voices = speechSynthesis.getVoices();
                speechVoices.count = voices.length;
                speechVoices.voices = voices.map(v => ({
                    name: v.name,
                    lang: v.lang,
                    default: v.default,
                    localService: v.localService
                }));
                speechVoices.available = true;
                resolve();
            };
            
            if (speechSynthesis.getVoices().length > 0) {
                getVoices();
            } else {
                speechSynthesis.onvoiceschanged = () => {
                    getVoices();
                };
                setTimeout(() => {
                    speechVoices.available = false;
                    resolve();
                }, 100);
            }
        });
    };

    // Plugin Detection
    const getPlugins = (): PluginInfo[] => {
        if (typeof navigator === 'undefined' || !navigator.plugins) {
            return [];
        }
        
        const pluginList: PluginInfo[] = [];
        
        // Note: Modern browsers have restricted plugin enumeration for privacy
        // Many browsers now return a fixed list or empty array
        for (let i = 0; i < navigator.plugins.length; i++) {
            const plugin = navigator.plugins[i];
            if (plugin) {
                pluginList.push({
                    name: plugin.name,
                    filename: plugin.filename || 'N/A',
                    description: plugin.description || 'N/A',
                    // @ts-ignore
                    version: plugin.version || undefined
                });
            }
        }
        
        // Try to detect common plugins through other methods
        // PDF viewer
        if ('pdfViewerEnabled' in navigator && (navigator as any).pdfViewerEnabled) {
            const hasPdfPlugin = pluginList.some(p => 
                p.name.toLowerCase().includes('pdf') || 
                p.description.toLowerCase().includes('pdf')
            );
            if (!hasPdfPlugin) {
                pluginList.push({
                    name: 'PDF Viewer',
                    filename: 'internal-pdf-viewer',
                    description: 'Browser PDF Viewer',
                    version: 'Built-in'
                });
            }
        }
        
        return pluginList;
    };

    // Generate Fingerprint Hash
    const generateFingerprint = async (data: any): Promise<string> => {
        try {
            const json = stableStringify(data);
            const msgUint8 = new TextEncoder().encode(json);
            const hashBuffer = await crypto.subtle.digest('SHA-256', msgUint8);
            const hashArray = Array.from(new Uint8Array(hashBuffer));
            return hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
        } catch (e) {
            // Fallback to simple hash
            let hash = 0;
            const str = JSON.stringify(data);
            for (let i = 0; i < str.length; i++) {
                const char = str.charCodeAt(i);
                hash = ((hash << 5) - hash) + char;
                hash = hash & hash;
            }
            return Math.abs(hash).toString(16);
        }
    };

    const checkWebGLSupport = (): string => {
        if (typeof document === 'undefined') return 'N/A';
        const canvas = document.createElement('canvas');
        let gl: WebGLRenderingContext | WebGL2RenderingContext | null = null;
        let contextAttempt: RenderingContext | null = null;

        // Try to get WebGL2 context
        contextAttempt = canvas.getContext('webgl2');
        if (contextAttempt && typeof WebGL2RenderingContext !== 'undefined' && contextAttempt instanceof WebGL2RenderingContext) {
            gl = contextAttempt;
        } else {
            // Try experimental WebGL2 if standard WebGL2 failed or wasn't the right type
            contextAttempt = canvas.getContext('experimental-webgl2');
            if (contextAttempt && typeof WebGL2RenderingContext !== 'undefined' && contextAttempt instanceof WebGL2RenderingContext) {
                gl = contextAttempt;
            }
        }

        // If no WebGL2 context was successfully obtained, try for WebGL1
        if (!gl) {
            contextAttempt = canvas.getContext('webgl');
            if (contextAttempt && typeof WebGLRenderingContext !== 'undefined' && contextAttempt instanceof WebGLRenderingContext) {
                gl = contextAttempt;
            } else {
                // Try experimental WebGL1 if standard WebGL1 failed or wasn't the right type
                contextAttempt = canvas.getContext('experimental-webgl');
                if (contextAttempt && typeof WebGLRenderingContext !== 'undefined' && contextAttempt instanceof WebGLRenderingContext) {
                    gl = contextAttempt;
                }
            }
        }

        if (gl) {
            // Determine if it's WebGL1 or WebGL2 for the return string
            if (typeof WebGL2RenderingContext !== 'undefined' && gl instanceof WebGL2RenderingContext) {
                return 'Supported (WebGL 2)';
            }
            return 'Supported (WebGL 1)';
        }

        media.gpuInfo = "Not supported";
        return 'Not Supported';
    };

    const checkWebGL2Support = (): string => {
        if (typeof document === 'undefined') return 'N/A';
        const canvas = document.createElement('canvas');
        let gl2Context: WebGL2RenderingContext | null = null;
        let contextAttempt: RenderingContext | null = null;

        contextAttempt = canvas.getContext('webgl2');
        if (contextAttempt && typeof WebGL2RenderingContext !== 'undefined' && contextAttempt instanceof WebGL2RenderingContext) {
            gl2Context = contextAttempt;
        } else {
            contextAttempt = canvas.getContext('experimental-webgl2');
            if (contextAttempt && typeof WebGL2RenderingContext !== 'undefined' && contextAttempt instanceof WebGL2RenderingContext) {
                gl2Context = contextAttempt;
            }
        }

        return gl2Context ? 'Supported' : 'Not Supported';
    };

    const detectIncognito = (): Promise<boolean> => {
        return new Promise<boolean>(resolve => {
            if (typeof navigator === 'undefined' || !('storage' in navigator) || !('estimate' in navigator.storage)) {
                // Fallback for environments like SSR or older browsers
                if (typeof localStorage !== 'undefined') {
                    try {
                        localStorage.setItem('incognito_test', 'test');
                        localStorage.removeItem('incognito_test');
                        resolve(false);
                    } catch (e) {
                        resolve(true);
                    }
                } else {
                    resolve(false); // Cannot determine
                }
                return;
            }
            (navigator.storage.estimate() as Promise<{ quota?: number, usage?: number }>) // quota can be undefined
                .then(({ quota }) => resolve(typeof quota === 'number' && quota < 120000000))
                .catch(() => resolve(false));
        });
    };

    const detectAdBlocker = (): Promise<boolean> => {
        return new Promise<boolean>(resolve => {
            if (typeof document === 'undefined') { resolve(false); return; }
            const fakeAd = document.createElement('div');
            fakeAd.className = 'ad_unit adsbox ad-placement ad-zone ad-space'; // Common ad blocker classes
            fakeAd.style.height = '1px'; fakeAd.style.position = 'absolute';
            fakeAd.style.left = '-9999px'; fakeAd.style.top = '-9999px'; fakeAd.style.opacity = '0';
            document.body.appendChild(fakeAd);
            setTimeout(() => {
                const isAdBlocked = !fakeAd.offsetHeight || fakeAd.style.display === 'none' || window.getComputedStyle(fakeAd).display === 'none';
                document.body.removeChild(fakeAd); resolve(isAdBlocked);
            }, 100);
        });
    };

    const getNavigationType = (): string => {
        if (typeof window !== 'undefined' && window.performance && 'getEntriesByType' in window.performance) {
            try {
                const navEntries = window.performance.getEntriesByType('navigation');
                if (navEntries.length > 0) {
                    const navEntry = navEntries[0] as PerformanceNavigationTiming;
                    return navEntry.type;
                }
                return 'N/A';
            } catch (error) { console.warn("Error accessing navigation type:", error); return 'N/A'; }
        }
        return 'N/A';
    };

    const formatSessionDuration = (startTime: number): string => {
        const duration = Math.floor((Date.now() - startTime) / 1000);
        const minutes = Math.floor(duration / 60);
        const seconds = duration % 60;
        return `${minutes}:${seconds.toString().padStart(2, '0')}`;
    };

    const checkAccessibilityPreferences = () => {
        if (typeof window === 'undefined' || typeof window.matchMedia === 'undefined') return;
        a11y.prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        if (window.matchMedia('(prefers-color-scheme: dark)').matches) a11y.prefersColorScheme = 'Dark';
        else if (window.matchMedia('(prefers-color-scheme: light)').matches) a11y.prefersColorScheme = 'Light';
        if (window.matchMedia('(prefers-contrast: more)').matches) a11y.prefersContrast = 'High';
        else if (window.matchMedia('(prefers-contrast: less)').matches) a11y.prefersContrast = 'Low';
        a11y.forcedColors = window.matchMedia('(forced-colors: active)').matches ? 'Active' : 'None';
        window.addEventListener('keydown', (e) => { if (e.key === 'Tab') a11y.keyboardNav = true; }, { once: true });
    };

    const detectScreenReader = (): boolean => {
        if (typeof window === 'undefined' || typeof navigator === 'undefined') return false;
        return (
            (typeof window.speechSynthesis !== 'undefined' && window.speechSynthesis.getVoices &&
                window.speechSynthesis.getVoices().some(v => v.name.includes('NVDA') || v.name.includes('JAWS'))) ||
            (typeof (window as any).webkitSpeechRecognition !== 'undefined' && navigator.userAgent.includes('Mac')) // Heuristic for VoiceOver
        );
    };

    // The visit record is kept in two places. Clearing one (the usual "clear
    // cookies and site data" for one store, or a script that wipes localStorage)
    // leaves the other, which then restores it: the trick "evercookies" use.
    type VisitRecord = {
        firstVisit: string; lastVisit: string; visitCount: number;
        firstVisitAt?: number; lastVisitAt?: number;
        /** Written by a version that keeps both copies. */
        mirrored?: boolean;
    };
    const VISIT_KEY = 'whoami_visit_history';

    // Reads the IndexedDB copy, or writes it when a record is given. Resolves
    // undefined if IndexedDB is missing, blocked or slow.
    const idbVisit = (rec?: VisitRecord) => new Promise<VisitRecord | undefined>((resolve) => {
        if (typeof indexedDB === 'undefined') return resolve(undefined);
        const timer = setTimeout(() => resolve(undefined), 1500);
        const done = (v: VisitRecord | undefined) => { clearTimeout(timer); resolve(v); };
        try {
            const req = indexedDB.open('whoami', 1);
            req.onupgradeneeded = () => req.result.createObjectStore('kv');
            req.onerror = () => done(undefined);
            req.onsuccess = () => {
                const db = req.result;
                try {
                    const store = db.transaction('kv', rec ? 'readwrite' : 'readonly').objectStore('kv');
                    const op = rec ? store.put(rec, VISIT_KEY) : store.get(VISIT_KEY);
                    op.onsuccess = () => done(rec ?? (op.result as VisitRecord | undefined));
                    op.onerror = () => done(undefined);
                } catch { done(undefined); }
                db.close();
            };
        } catch { done(undefined); }
    });

    const initializeVisitHistory = async () => {
        history.navigationType = getNavigationType();
        history.sessionStart = Date.now();
        setInterval(() => { history.sessionDuration = formatSessionDuration(history.sessionStart); }, 1000);

        let local: VisitRecord | null = null;
        let localOk = true;
        try {
            const raw = localStorage.getItem(VISIT_KEY);
            local = raw ? JSON.parse(raw) : null;
        } catch { localOk = false; }
        const idb = await idbVisit();

        if (!local && idb) history.restoredFrom = 'IndexedDB';
        else if (local?.mirrored && !idb && typeof indexedDB !== 'undefined') history.restoredFrom = 'localStorage';

        const prev = local || idb || null;
        const now = Date.now();
        const stamp = new Date(now).toLocaleString();
        if (prev) {
            history.firstVisit = prev.firstVisit || stamp;
            history.lastVisit = prev.lastVisit || 'N/A';
            history.visitCount = (prev.visitCount || 0) + 1;
            history.previousVisitAt = prev.lastVisitAt ?? null;
        } else {
            history.firstVisit = stamp;
        }
        history.ready = true;

        const rec: VisitRecord = {
            firstVisit: history.firstVisit, lastVisit: stamp, visitCount: history.visitCount,
            firstVisitAt: prev?.firstVisitAt ?? now, lastVisitAt: now, mirrored: true,
        };
        if (localOk) {
            try { localStorage.setItem(VISIT_KEY, JSON.stringify(rec)); } catch { /* full or blocked */ }
        }
        await idbVisit(rec);

        if (history.restoredFrom) {
            const cleared = history.restoredFrom === 'IndexedDB' ? 'localStorage' : 'IndexedDB';
            logEvent('detect', `Your ${cleared} was empty, but ${history.restoredFrom} still remembered you: visit ${history.visitCount}. Both copies are back.`);
        } else if (history.visitCount > 1) {
            logEvent('detect', `Recognized you from a previous visit. This is visit ${history.visitCount}.`);
        }
    };

    const checkMediaSupport = () => {
        if (typeof document === 'undefined') return;
        const videoFormats: string[] = []; const audioFormats: string[] = [];
        const videoEl = document.createElement('video');
        const videoTypes = { 'video/mp4': 'MP4', 'video/webm': 'WebM', 'video/ogg': 'Ogg Video' };
        for (const [mime, label] of Object.entries(videoTypes)) {
            if (videoEl.canPlayType(mime) !== '') videoFormats.push(label);
        }
        const audioEl = document.createElement('audio');
        const audioTypes = { 'audio/mpeg': 'MP3', 'audio/wav': 'WAV', 'audio/ogg': 'Ogg Audio', 'audio/aac': 'AAC', 'audio/flac': 'FLAC' };
        for (const [mime, label] of Object.entries(audioTypes)) {
            if (audioEl.canPlayType(mime) !== '') audioFormats.push(label);
        }
        media.videoFormats = videoFormats.join(', ') || 'None detected';
        media.audioFormats = audioFormats.join(', ') || 'None detected';
    };

    const checkCommonFonts = () => {
        if (typeof window === 'undefined' || typeof document === 'undefined') return;
        fonts.defaultSize = parseFloat(window.getComputedStyle(document.body).fontSize);
        
        // Use the enhanced font detection
        fonts.available = detectFonts();
        
        const computedFont = window.getComputedStyle(document.body).fontFamily;
        fonts.systemFont = computedFont.split(',')[0].replace(/["']/g, '').trim();

        const bodyStyle = window.getComputedStyle(document.body);
        const smoothingValue = bodyStyle.getPropertyValue('-webkit-font-smoothing') ||
            bodyStyle.getPropertyValue('-moz-osx-font-smoothing') ||
            bodyStyle.getPropertyValue('font-smooth');
        fonts.smoothing = smoothingValue === 'antialiased' ? 'Enabled (antialiased)' : (smoothingValue ? smoothingValue : 'Default');
    };

    const collectPerformanceMetrics = () => {
        if (typeof window === 'undefined' || !window.performance || !('getEntriesByType' in window.performance)) {
            performanceMetrics.pageLoadTime = -1; /* Indicate not available */ return;
        }
        try {
            const navEntries = window.performance.getEntriesByType('navigation');
            if (navEntries.length > 0) {
                const navTiming = navEntries[0] as PerformanceNavigationTiming;
                performanceMetrics.pageLoadTime = Math.round(navTiming.loadEventEnd - navTiming.startTime);
                performanceMetrics.domContentLoaded = Math.round(navTiming.domContentLoadedEventEnd - navTiming.startTime);
            }
            const paintEntries = window.performance.getEntriesByType('paint');
            const fp = paintEntries.find(entry => entry.name === 'first-paint');
            const fcp = paintEntries.find(entry => entry.name === 'first-contentful-paint');
            if (fp) performanceMetrics.firstPaint = Math.round(fp.startTime);
            if (fcp) performanceMetrics.firstContentfulPaint = Math.round(fcp.startTime);

            const resources = window.performance.getEntriesByType('resource') as PerformanceResourceTiming[];
            performanceMetrics.resources = resources.map(res => ({
                name: res.name,
                duration: Math.round(res.duration),
                size: formatBytes(res.encodedBodySize || res.transferSize || 0)
            }));
        } catch (error) { console.warn("Error accessing performance metrics:", error); }
    };

    const checkStorageQuota = async () => {
        if (typeof navigator === 'undefined' || !('storage' in navigator) || !('estimate' in navigator.storage)) {
            storageInfo.quota = 'API Not Available'; storageInfo.usage = 'API Not Available';
            storageInfo.persistentStorage = 'API Not Available'; return;
        }
        try {
            const estimate = await navigator.storage.estimate();
            storageInfo.quota = formatBytes(estimate.quota || 0);
            storageInfo.usage = formatBytes(estimate.usage || 0);
            if ('persist' in navigator.storage && 'persisted' in navigator.storage) { // persist() and persisted()
                storageInfo.persistentStorage = await navigator.storage.persisted() ? 'Granted' : 'Not Granted';
            } else { storageInfo.persistentStorage = 'API Not Available'; }
        } catch (e) {
            console.warn('Storage API error:', e);
            storageInfo.quota = 'Error'; storageInfo.usage = 'Error'; storageInfo.persistentStorage = 'Error';
        }
    };

    const getSecurityHeaders = () => {
        if (typeof document === 'undefined') return;
        security.csp = document.querySelector('meta[http-equiv="Content-Security-Policy"]') ? 'Set (meta)' : 'Not detected (meta)';
        security.coop = document.querySelector('meta[http-equiv="Cross-Origin-Opener-Policy"]') ? 'Set (meta)' : 'Not detected (meta)';
        const referrerMeta = document.querySelector('meta[name="referrer"]');
        security.referrerPolicy = referrerMeta ? (referrerMeta.getAttribute('content') || 'Empty') : 'Not set (meta)';
    };

    type GeoResult = {
        ip: string; city?: string; region?: string; country?: string;
        isp?: string; timezone?: string; latitude?: number; longitude?: number;
    };

    const fetchJSON = async (url: string, timeoutMs = 6000): Promise<any> => {
        const ctrl = new AbortController();
        const timer = setTimeout(() => ctrl.abort(), timeoutMs);
        try {
            const res = await fetch(url, { signal: ctrl.signal });
            if (!res.ok) throw new Error(`${new URL(url).host}: HTTP ${res.status}`);
            return await res.json();
        } finally {
            clearTimeout(timer);
        }
    };

    const num = (v: unknown): number | undefined => {
        const n = typeof v === 'string' ? parseFloat(v) : (v as number);
        return Number.isFinite(n) ? n : undefined;
    };

    // Geolocation providers, tried in order. Some (ipinfo in particular) refuse
    // Tor exit nodes and VPN ranges, and their error replies lack CORS headers,
    // so the browser reports a CORS failure. Fall through to the next one.
    const geoProviders: Array<() => Promise<GeoResult>> = [
        async () => {
            const d = await fetchJSON('https://ipinfo.io/json');
            const [lat, lon] = (d.loc || '').split(',');
            return { ip: d.ip, city: d.city, region: d.region, country: d.country,
                isp: d.org, timezone: d.timezone, latitude: num(lat), longitude: num(lon) };
        },
        async () => {
            const d = await fetchJSON('https://ipwho.is/');
            if (d.success === false) throw new Error(`ipwho.is: ${d.message || 'lookup failed'}`);
            return { ip: d.ip, city: d.city, region: d.region, country: d.country_code,
                isp: d.connection?.org || d.connection?.isp, timezone: d.timezone?.id,
                latitude: num(d.latitude), longitude: num(d.longitude) };
        },
        async () => {
            const d = await fetchJSON('https://get.geojs.io/v1/ip/geo.json');
            return { ip: d.ip, city: d.city, region: d.region, country: d.country_code,
                isp: d.organization_name || d.organization, timezone: d.timezone,
                latitude: num(d.latitude), longitude: num(d.longitude) };
        },
    ];

    const lookupIP = async (): Promise<GeoResult> => {
        const errors: string[] = [];
        for (const provider of geoProviders) {
            try {
                const geo = await provider();
                if (geo.ip) return geo;
                errors.push('empty response');
            } catch (e: any) {
                errors.push(e?.message || String(e));
            }
        }
        // No geolocation available; at least try to show the public IP.
        try {
            const d = await fetchJSON('https://api.ipify.org?format=json');
            if (d.ip) {
                ipError.value = 'Location lookup failed (common on Tor and some VPNs).';
                return { ip: d.ip };
            }
        } catch (e: any) {
            errors.push(e?.message || String(e));
        }
        throw new Error(errors.join('; '));
    };

    const initializeAllData = async () => {
        isLoading.value = true;
        ipError.value = null;

        if (typeof window === 'undefined' || typeof navigator === 'undefined' || typeof document === 'undefined') {
            isLoading.value = false;
            ipError.value = "Cannot gather data in this environment.";
            return;
        }

        probes.screen = true;
        initializeVisitHistory().catch((e) => {
            console.warn('Unable to read visit history:', e);
            history.ready = true;
        });

        // Fetch IP Information
        try {
            const geo = await lookupIP();
            userInfo.ipAddress = geo.ip;
            userInfo.city = geo.city; userInfo.region = geo.region; userInfo.country = geo.country;
            userInfo.isp = geo.isp; userInfo.ipTimezone = geo.timezone;
            if (geo.latitude != null && geo.longitude != null) {
                userInfo.latitude = geo.latitude; userInfo.longitude = geo.longitude;
            }
        } catch (error: any) {
            console.error("Error fetching IP info:", error);
            ipError.value = `Could not load IP information: ${error?.message}`;
            userInfo.ipAddress = 'Error fetching';
        }
        probes.network = true;

        // User Agent Data
        if ('userAgentData' in navigator) {
            const uaData = (navigator as any).userAgentData as UserAgentData;
            if (uaData.brands && uaData.brands.length > 0) {
                const primaryBrand = uaData.brands.find(b => !['Chromium', 'Google Chrome', 'Not;A=Brand', 'Not A;Brand'].includes(b.brand)) ||
                    uaData.brands.find(b => b.brand !== "Not;A=Brand" && b.brand !== "Not A;Brand") || // Broader filter
                    uaData.brands[0];
                if (primaryBrand) userInfo.browserNameVersion = `${primaryBrand.brand} ${primaryBrand.version}`;
            }
            userInfo.osNameVersion = uaData.platform || 'N/A';
            userInfo.isMobile = uaData.mobile || false;
        } else {
            // Fallback to parsing user agent
            const parsed = parseUserAgent(navigator.userAgent);
            if (userInfo.browserNameVersion === 'N/A') userInfo.browserNameVersion = parsed.browser;
            if (userInfo.osNameVersion === 'N/A') userInfo.osNameVersion = parsed.os;
        }

        // Battery API
        if ('getBattery' in navigator) {
            try {
                const batteryManager = await (navigator as any).getBattery();
                const updateBatteryInfo = () => {
                    userInfo.battery = {
                        charging: batteryManager.charging, level: batteryManager.level * 100, // %
                        chargingTime: batteryManager.chargingTime, dischargingTime: batteryManager.dischargingTime,
                    };
                };
                updateBatteryInfo();
                batteryManager.addEventListener('chargingchange', updateBatteryInfo);
                batteryManager.addEventListener('levelchange', updateBatteryInfo);
                batteryManager.addEventListener('chargingtimechange', updateBatteryInfo);
                batteryManager.addEventListener('dischargingtimechange', updateBatteryInfo);
            } catch (error) {
                console.warn("Battery Status API error:", error);
                userInfo.battery = { error: "Battery API error", charging: false, level: -1, chargingTime: Infinity, dischargingTime: Infinity };
            }
        } else {
            userInfo.battery = { error: "Battery API not supported", charging: false, level: -1, chargingTime: Infinity, dischargingTime: Infinity };
        }

        // Permissions
        if ('permissions' in navigator && typeof navigator.permissions.query === 'function') {
            const checkPermission = async (name: PermissionName, target: keyof PermissionsState) => {
                try {
                    const status = await navigator.permissions.query({ name });
                    permissions[target] = status.state;
                } catch (e) {
                    console.warn(`Error querying ${name} permission:`, e);
                    permissions[target] = 'Not Queryable';
                }
            };
            await Promise.all([
                checkPermission('geolocation', 'geolocation'),
                checkPermission('notifications', 'notifications'),
                checkPermission('camera', 'camera'),
                checkPermission('microphone', 'microphone')
            ]);
        }

        // Sensors
        if (sensors.available && 'DeviceMotionEvent' in window) {
            window.addEventListener('devicemotion', (event) => {
                sensors.liveData = JSON.stringify({
                    acceleration: {
                        x: event.acceleration?.x?.toFixed(2) || 'N/A',
                        y: event.acceleration?.y?.toFixed(2) || 'N/A',
                        z: event.acceleration?.z?.toFixed(2) || 'N/A'
                    },
                    rotationRate: {
                        alpha: event.rotationRate?.alpha?.toFixed(2) || 'N/A',
                        beta: event.rotationRate?.beta?.toFixed(2) || 'N/A',
                        gamma: event.rotationRate?.gamma?.toFixed(2) || 'N/A',
                    },
                    interval: event.interval
                }, null, 2);
            }, { once: true, passive: true });
        }

        // Each probe is isolated: privacy browsers (Brave, Tor, LibreWolf...) block
        // or booby-trap many of these APIs, and one throwing must not stall the page.
        const safely = async <T>(label: string, fn: () => T | Promise<T>): Promise<T | undefined> => {
            try {
                return await fn();
            } catch (e) {
                console.warn(`${label} probe failed:`, e);
                return undefined;
            }
        };

        // Enhanced fingerprinting methods
        media.webgl = (await safely('WebGL', checkWebGLSupport)) ?? 'Error';
        media.webgl2 = (await safely('WebGL2', checkWebGL2Support)) ?? 'Error';
        await safely('Media support', checkMediaSupport);
        
        // New fingerprinting techniques
        canvasFingerprint.fingerprint = (await safely('Canvas', getCanvasFingerprint)) ?? canvasFingerprint.fingerprint;
        probes.canvas = true;
        audioFingerprint.fingerprint = (await safely('Audio', getAudioFingerprint)) ?? audioFingerprint.fingerprint;
        probes.audio = true;
        await safely('WebGL fingerprint', getWebGLFingerprint);
        probes.webgl = true;
        await safely('Timezone', getTimezoneInfo);
        await safely('Media devices', getMediaDevices);
        localIPs.value = (await safely('WebRTC local IPs', getLocalIPs)) ?? [];
        await safely('Speech voices', getSpeechVoices);
        plugins.value = (await safely('Plugins', getPlugins)) ?? [];
        await safely('Client hints', getClientHints);
        
        await safely('Storage', checkStorageQuota);
        await safely('Security headers', getSecurityHeaders);

        try {
            document.cookie = "test_3pc=1; SameSite=None; Secure; Max-Age=10"; // Test cookie
            security.thirdPartyCookies = document.cookie.includes('test_3pc=1');
        } catch (e) {
            security.thirdPartyCookies = false;
        }

        security.incognito = (await safely('Incognito', detectIncognito)) ?? false;
        security.adBlocker = (await safely('Ad blocker', detectAdBlocker)) ?? false;
        await safely('Fonts', checkCommonFonts);
        probes.fonts = true;
        await safely('Accessibility', checkAccessibilityPreferences);
        a11y.screenReader = (await safely('Screen reader', detectScreenReader)) ?? a11y.screenReader;

        // Generate the fingerprint hash
        fingerprint.components = {
            canvas: canvasFingerprint.fingerprint,
            audio: audioFingerprint.fingerprint,
            webgl: webglFingerprint,
            fonts: Object.keys(fonts.available).filter(font => fonts.available[font]),
            timezone: timezoneInfo.timezone,
            screen: {
                width: userInfo.screenWidth,
                height: userInfo.screenHeight,
                colorDepth: userInfo.colorDepth,
                pixelRatio: userInfo.devicePixelRatio
            },
            navigator: {
                language: userInfo.language,
                platform: userInfo.platform,
                cpuCores: userInfo.cpuCores,
                deviceMemory: userInfo.deviceMemory
            },
            plugins: plugins.value.map(p => p.name)
        };
        
        fingerprint.hash = (await safely('Fingerprint hash', () => generateFingerprint(fingerprint.components))) ?? fingerprint.hash;

        // Delay performance collection slightly to allow other async ops to settle
        setTimeout(() => {
            collectPerformanceMetrics();
            isLoading.value = false;
        }, 500);

        window.addEventListener('resize', () => {
            userInfo.windowInnerWidth = window.innerWidth;
            userInfo.windowInnerHeight = window.innerHeight;
            userInfo.screenOrientation = screen.orientation?.type || 'N/A';
        }, { passive: true });

        if ((navigator as any).connection) {
            const connection = (navigator as any).connection;
            const updateConnectionInfo = () => {
                userInfo.connectionType = connection.type || 'N/A';
                userInfo.effectiveConnectionType = connection.effectiveType || 'N/A';
                userInfo.downlink = connection.downlink || 'N/A';
                userInfo.rtt = connection.rtt || 'N/A';
                userInfo.saveData = connection.saveData || false;
            };
            updateConnectionInfo();
            connection.addEventListener('change', updateConnectionInfo);
        }

        window.addEventListener('online', () => userInfo.isOnline = true, { passive: true });
        window.addEventListener('offline', () => userInfo.isOnline = false, { passive: true });
    };

    // Initialize data when the composable is first used
    if (typeof window !== 'undefined') {
        initializeAllData().catch((e) => {
            console.error('Data collection failed:', e);
            isLoading.value = false;
        });
    } else {
        isLoading.value = false;
    }

    return {
        isLoading: readonly(isLoading), 
        ipError: readonly(ipError),
        userInfo: readonly(userInfo), 
        permissions: readonly(permissions),
        apiSupport: readonly(apiSupport), 
        sensors: readonly(sensors),
        storageInfo: readonly(storageInfo), 
        media: readonly(media),
        performanceMetrics: readonly(performanceMetrics), 
        security: readonly(security),
        fonts: readonly(fonts), 
        a11y: readonly(a11y), 
        history: readonly(history),
        probes: readonly(probes),
        // New enhanced fingerprinting data
        canvasFingerprint: readonly(canvasFingerprint),
        audioFingerprint: readonly(audioFingerprint),
        webglFingerprint: readonly(webglFingerprint),
        mediaDevices: readonly(mediaDevices),
        timezoneInfo: readonly(timezoneInfo),
        speechVoices: readonly(speechVoices),
        localIPs: readonly(localIPs),
        plugins: readonly(plugins),
        clientHints: readonly(clientHints),
        fingerprint: readonly(fingerprint)
    };
}