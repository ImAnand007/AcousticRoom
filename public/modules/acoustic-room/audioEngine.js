import { WavEncoder } from './wavEncoder.js';
import { locationOf } from './roomScene.js';

export const signals = {pink:'Pink Noise', sweep:'Log Sweep', impulse:'Impulse', tone:'440 Hz Tone'};

function generate(type) {
    const rate=44100;
    const duration={pink:30,sweep:10,impulse:2,tone:5}[type];
    const buffer=new AudioBuffer({sampleRate:rate, length:duration*rate, numberOfChannels:1});
    const samples=buffer.getChannelData(0);
    const exponent=Math.log(1000)/duration;
    // Sum independent noise bands updated at successive powers of two.
    const bands=new Float32Array(15);
    let sum=0;
    for(let i=0;i<samples.length;i++) {
        const t=i/rate;
        if(type==='pink') {
            const j=31-Math.clz32((i+1)&-(i+1));
            if(j<bands.length) {
                sum-=bands[j];
                bands[j]=Math.random()*2-1;
                sum+=bands[j];
            }
            samples[i]=(sum+Math.random()*2-1)*.042;
        } else if(type==='impulse') samples[i]=i===0?.8:0;
        else {
            const phase=type==='tone'?440*t:20*Math.expm1(t*exponent)/exponent;
            samples[i]=.12*Math.sin(2*Math.PI*phase)*Math.min(1,t*100,(duration-t)*100);
        }
    }
    return buffer;
}

// Playback and offline export share the same listener-relative signal path.
function graph(ctx, count) {
    const input=ctx.createGain(), mix=ctx.createGain(), out=ctx.createGain();
    const reflection=ctx.createDelay(.5), feedback=ctx.createGain(), wet=ctx.createGain();
    const damping=ctx.createBiquadFilter();
    mix.connect(out);
    mix.connect(reflection).connect(damping).connect(wet).connect(out);
    damping.connect(feedback).connect(reflection);
    out.connect(ctx.destination);
    // Upmix mono signals into both inputs. A stereo file keeps its left and
    // right feeds on their assigned speakers even when dragged across the room.
    input.channelCountMode='explicit';
    input.channelCount=2;
    const split=ctx.createChannelSplitter(2);
    input.connect(split);
    const binaural=ctx.createGain(), stereo=ctx.createGain();
    binaural.connect(mix);
    stereo.connect(mix);
    const paths=Array.from({length:count},()=>{
        const gain=ctx.createGain(), eq=ctx.createBiquadFilter(), delay=ctx.createDelay(.25), pan=ctx.createStereoPanner();
        const spatial=ctx.createPanner();
        spatial.panningModel='HRTF';
        // Gain and propagation time are computed in metres below.
        spatial.rolloffFactor=0;
        const feed=[ctx.createGain(),ctx.createGain()];
        feed.forEach((node,index)=>split.connect(node,index).connect(gain));
        gain.connect(eq).connect(delay);
        delay.connect(spatial).connect(binaural);
        delay.connect(pan).connect(stereo);
        return {gain,eq,delay,pan,spatial,feed};
    });
    return {input,out,paths,update(state,volume,instant=false) {
        const {channels,mic,room,bass}=state;
        const solo=channels.some(ch=>ch.solo);
        const sub=bass && channels.some(ch=>ch.id==='LFE');
        const set=(p,value)=>{
            if(instant) p.value=value;
            else p.setTargetAtTime(value,ctx.currentTime,.012);
        };
        const yaw=(room.heading||0)*Math.PI/180;
        const sin=Math.sin(yaw),cos=Math.cos(yaw);
        set(binaural.gain,state.spatial===false?0:1);
        set(stereo.gain,state.spatial===false?1:0);
        set(out.gain,volume*room.micGain/Math.sqrt(count));
        set(reflection.delayTime,2*room.size/343);
        set(damping.frequency,12000-11000*room.damping);
        set(feedback.gain,.7-.55*room.damping);
        set(wet.gain,room.reverb*.7);
        channels.forEach((ch,i)=>{
            const {gain,eq,pan,delay,spatial,feed}=paths[i];
            const left=['FL','SL','BL','TFL'].includes(ch.id);
            const right=['FR','SR','BR','TFR'].includes(ch.id);
            set(feed[0].gain,left?1:right?0:.5);
            set(feed[1].gain,right?1:left?0:.5);
            const [x,z,y]=locationOf(ch);
            // Rotate the room into head coordinates. The camera is independent.
            const dx=x-mic[0], dz=z-mic[1];
            const d=Math.hypot(dx,dz,y);
            const earX=cos*dx+sin*dz;
            set(spatial.positionX,earX);
            set(spatial.positionY,y);
            set(spatial.positionZ,d<.001?-.001:cos*dz-sin*dx);
            const level=ch.muted || (solo && !ch.solo)?0:10**(ch.trim/20)*(ch.phase?-1:1);
            set(gain.gain,level/Math.max(1,d)**room.rolloff);
            set(delay.delayTime,d/343+ch.delay/1000);
            set(pan.pan,Math.max(-1,Math.min(1,earX/Math.max(.01,d))));
            eq.type=sub && ch.id!=='LFE'?'highpass':'lowpass';
            set(eq.frequency,sub?ch.xover:Math.min(ctx.sampleRate*.48,20000-room.damping*8000));
        });
    }};
}

export class AudioEngine {
    constructor() {
        this.loop=true;
        this.offset=0;
        this.volume=.75;
        this.setSignal('pink');
    }
    get time() {
        return this.source?(this.ctx.currentTime-this.start)%this.buffer.duration:this.offset;
    }
    setSignal(type,buffer,name) {
        this.stop();
        this.type=type;
        this.name=name||signals[type];
        this.buffer=buffer||generate(type);
    }
    init() {
        if(!this.ctx) this.ctx=new AudioContext({sampleRate:44100});
        return this.ctx.resume();
    }
    update(state,volume) {
        this.state=state;
        this.volume=volume;
        if(!this.ctx) return;
        if(this.bus?.paths.length!==state.channels.length) {
            this.bus?.out.disconnect();
            this.source?.disconnect();
            this.bus=graph(this.ctx,state.channels.length);
            this.source?.connect(this.bus.input);
            const split=this.ctx.createChannelSplitter(2);
            this.bus.out.connect(split);
            this.meters=[0,1].map(i=>{
                const meter=this.ctx.createAnalyser();
                split.connect(meter,i);
                return meter;
            });
            this.samples=new Float32Array(this.meters[0].fftSize);
            this.bus.update(state,volume,true);
        } else this.bus.update(state,volume);
    }
    levels() {
        if(!this.meters) return [0,0];
        return this.meters.map(m=>{
            m.getFloatTimeDomainData(this.samples);
            let sum=0;
            for(const x of this.samples) sum+=x*x;
            return Math.sqrt(sum/this.samples.length);
        });
    }
    async play() {
        await this.init();
        if(this.source) return;
        this.update(this.state,this.volume);
        const source=this.ctx.createBufferSource();
        source.buffer=this.buffer;
        source.loop=this.loop;
        source.connect(this.bus.input);
        this.start=this.ctx.currentTime-this.offset;
        source.start(0,this.offset);
        this.source=source;
        source.onended=()=>{
            if(this.source===source) {
                this.stop();
                this.ended?.();
            }
        };
    }
    stop(pause=false) {
        this.offset=pause?this.time:0;
        if(this.source) {
            this.source.onended=null;
            this.source.stop();
            this.source.disconnect();
            this.source=null;
        }
    }
    async seek(t) {
        const playing=!!this.source;
        this.stop();
        this.offset=Math.max(0,Math.min(this.buffer.duration-.001,t));
        if(playing) await this.play();
    }
    async exportWAV(duration,filename) {
        const rate=44100;
        const offline=new OfflineAudioContext(2,rate*duration,rate);
        const bus=graph(offline,this.state.channels.length);
        bus.update(this.state,this.volume,true);
        const src=offline.createBufferSource();
        src.buffer=this.buffer;
        src.loop=this.loop;
        src.connect(bus.input);
        src.start();
        const buffer=await offline.startRendering();
        const encoder=new WavEncoder();
        encoder.downloadBlob(encoder.encode(buffer),filename+'.wav');
    }
}
