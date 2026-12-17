// Web Audio API Sound Synthesizer for Tennis Game (zero external assets needed)

class TennisAudio {
    private ctx: AudioContext | null = null;
    private enabled: boolean = true;
    private speechEnabled: boolean = true;
    private lastSpeechTime: number = 0;

    constructor() {
        // AudioContext will be initialized on first user gesture
    }

    private initContext() {
        if (!this.ctx) {
            const AudioContextClass = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
            if (AudioContextClass) {
                this.ctx = new AudioContextClass();
            }
        }
        if (this.ctx && this.ctx.state === 'suspended') {
            this.ctx.resume();
        }
    }

    public toggleMute(): boolean {
        this.enabled = !this.enabled;
        return this.enabled;
    }

    public isMuted(): boolean {
        return !this.enabled;
    }

    public setSpeechEnabled(enable: boolean) {
        this.speechEnabled = enable;
    }

    /**
     * Synthesizes tennis racket impact sound
     */
    public playRacketHit(type: 'flat' | 'topspin' | 'slice' | 'smash' = 'flat', power: number = 1.0) {
        if (!this.enabled) return;
        this.initContext();
        if (!this.ctx) return;

        const now = this.ctx.currentTime;
        const volume = Math.min(1.0, Math.max(0.2, power));

        // 1. Transient burst (noise puncture of strings)
        const bufferSize = this.ctx.sampleRate * 0.04;
        const noiseBuffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
        const output = noiseBuffer.getChannelData(0);
        for (let i = 0; i < bufferSize; i++) {
            output[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.15));
        }

        const noise = this.ctx.createBufferSource();
        noise.buffer = noiseBuffer;

        const noiseFilter = this.ctx.createBiquadFilter();
        noiseFilter.type = 'bandpass';
        noiseFilter.frequency.setValueAtTime(type === 'slice' ? 3200 : 2200, now);
        noiseFilter.Q.setValueAtTime(3.0, now);

        const noiseGain = this.ctx.createGain();
        noiseGain.gain.setValueAtTime(volume * 0.9, now);
        noiseGain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);

        noise.connect(noiseFilter);
        noiseFilter.connect(noiseGain);
        noiseGain.connect(this.ctx.destination);

        // 2. Tonal string resonance (pop / "tock" frequency)
        const osc = this.ctx.createOscillator();
        const oscGain = this.ctx.createGain();

        let baseFreq = 480;
        if (type === 'smash') baseFreq = 580;
        if (type === 'slice') baseFreq = 380;
        if (type === 'topspin') baseFreq = 510;

        osc.type = 'triangle';
        osc.frequency.setValueAtTime(baseFreq * 1.5, now);
        osc.frequency.exponentialRampToValueAtTime(baseFreq, now + 0.04);
        osc.frequency.exponentialRampToValueAtTime(80, now + 0.12);

        oscGain.gain.setValueAtTime(volume * 0.8, now);
        oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);

        osc.connect(oscGain);
        oscGain.connect(this.ctx.destination);

        noise.start(now);
        osc.start(now);
        osc.stop(now + 0.15);
    }

    /**
     * Synthesizes tennis ball court bounce
     */
    public playBounce(surface: 'grass' | 'clay' | 'hard' = 'hard', speed: number = 1.0) {
        if (!this.enabled) return;
        this.initContext();
        if (!this.ctx) return;

        const now = this.ctx.currentTime;
        const volume = Math.min(1.0, Math.max(0.15, speed * 0.6));

        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        const filter = this.ctx.createBiquadFilter();

        let startFreq = 220;
        let duration = 0.08;
        if (surface === 'grass') {
            startFreq = 160;
            filter.frequency.setValueAtTime(400, now);
        } else if (surface === 'clay') {
            startFreq = 190;
            filter.frequency.setValueAtTime(550, now);
        } else {
            // hard court: crisp sound
            startFreq = 260;
            filter.frequency.setValueAtTime(800, now);
            duration = 0.06;
        }

        osc.type = 'sine';
        osc.frequency.setValueAtTime(startFreq, now);
        osc.frequency.exponentialRampToValueAtTime(45, now + duration);

        gain.gain.setValueAtTime(volume * 0.7, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

        osc.connect(filter);
        filter.connect(gain);
        gain.connect(this.ctx.destination);

        osc.start(now);
        osc.stop(now + duration + 0.02);
    }

    /**
     * Synthesizes net cord brush sound
     */
    public playNetCord() {
        if (!this.enabled) return;
        this.initContext();
        if (!this.ctx) return;

        const now = this.ctx.currentTime;
        const bufferSize = this.ctx.sampleRate * 0.12;
        const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
        const data = buffer.getChannelData(0);
        for (let i = 0; i < bufferSize; i++) {
            data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.3));
        }

        const source = this.ctx.createBufferSource();
        source.buffer = buffer;

        const filter = this.ctx.createBiquadFilter();
        filter.type = 'bandpass';
        filter.frequency.setValueAtTime(1400, now);
        filter.Q.setValueAtTime(4.0, now);

        const gain = this.ctx.createGain();
        gain.gain.setValueAtTime(0.6, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);

        source.connect(filter);
        filter.connect(gain);
        gain.connect(this.ctx.destination);

        source.start(now);
    }

    /**
     * Synthesizes crowd cheering / applause
     */
    public playCheer(intensity: 'small' | 'medium' | 'big' = 'medium') {
        if (!this.enabled) return;
        this.initContext();
        if (!this.ctx) return;

        const duration = intensity === 'big' ? 2.5 : intensity === 'medium' ? 1.6 : 0.9;
        const volume = intensity === 'big' ? 0.45 : intensity === 'medium' ? 0.3 : 0.18;
        const now = this.ctx.currentTime;

        const bufferSize = this.ctx.sampleRate * duration;
        const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
        const data = buffer.getChannelData(0);

        // Generate pink-like noise with applause rhythmic modulation
        let b0 = 0, b1 = 0, b2 = 0;
        for (let i = 0; i < bufferSize; i++) {
            const white = Math.random() * 2 - 1;
            b0 = 0.99765 * b0 + white * 0.0990460;
            b1 = 0.96300 * b1 + white * 0.2965164;
            b2 = 0.57000 * b2 + white * 1.0526913;
            const pink = (b0 + b1 + b2 + white * 0.1848) * 0.2;

            // Applause bursts
            const t = i / this.ctx.sampleRate;
            const flutter = 1 + 0.3 * Math.sin(t * 28 + Math.sin(t * 12));
            const envelope = Math.sin(Math.min(1, t / (duration * 0.2)) * Math.PI * 0.5) * 
                             Math.max(0, 1 - (t / duration));
            data[i] = pink * flutter * envelope;
        }

        const source = this.ctx.createBufferSource();
        source.buffer = buffer;

        const filter = this.ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(2800, now);

        const gain = this.ctx.createGain();
        gain.gain.setValueAtTime(volume, now);
        gain.gain.linearRampToValueAtTime(0.001, now + duration);

        source.connect(filter);
        filter.connect(gain);
        gain.connect(this.ctx.destination);

        source.start(now);
    }

    /**
     * Synthesizes umpire fault / out buzzer
     */
    public playFaultBuzzer() {
        if (!this.enabled) return;
        this.initContext();
        if (!this.ctx) return;

        const now = this.ctx.currentTime;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();

        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(140, now);
        osc.frequency.setValueAtTime(110, now + 0.1);

        gain.gain.setValueAtTime(0.3, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);

        osc.connect(gain);
        gain.connect(this.ctx.destination);

        osc.start(now);
        osc.stop(now + 0.26);
    }

    /**
     * Synthesizes target hit chime in arcade mode
     */
    public playTargetHit(combo: number = 1) {
        if (!this.enabled) return;
        this.initContext();
        if (!this.ctx) return;

        const now = this.ctx.currentTime;
        const pitches = [523.25, 659.25, 783.99, 1046.50, 1318.51];
        const pitch = pitches[Math.min(pitches.length - 1, combo - 1)] || 800;

        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();

        osc.type = 'sine';
        osc.frequency.setValueAtTime(pitch, now);
        osc.frequency.exponentialRampToValueAtTime(pitch * 1.5, now + 0.2);

        gain.gain.setValueAtTime(0.35, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);

        osc.connect(gain);
        gain.connect(this.ctx.destination);

        osc.start(now);
        osc.stop(now + 0.26);
    }

    /**
     * Announces tennis calls through Web Speech API
     */
    public speakCall(text: string) {
        if (!this.speechEnabled || !this.enabled) return;
        if (!('speechSynthesis' in window)) return;

        const now = Date.now();
        // Prevent speech overlap chatter
        if (now - this.lastSpeechTime < 800) return;
        this.lastSpeechTime = now;

        try {
            window.speechSynthesis.cancel();
            const utterance = new SpeechSynthesisUtterance(text);
            utterance.rate = 1.1;
            utterance.pitch = 0.95;
            utterance.volume = 0.85;

            // Pick an English voice if available
            const voices = window.speechSynthesis.getVoices();
            const englishVoice = voices.find(v => v.lang.startsWith('en') && (v.name.includes('Natural') || v.name.includes('Google') || v.name.includes('Standard')));
            if (englishVoice) {
                utterance.voice = englishVoice;
            }

            window.speechSynthesis.speak(utterance);
        } catch {
            // Speech synthesis not available or blocked by permissions
        }
    }
}

export const tennisAudio = new TennisAudio();
