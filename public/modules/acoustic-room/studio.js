import { RoomScene, thumbnail, locationOf } from './roomScene.js';
import { AudioEngine, signals } from './audioEngine.js';
import { WavEncoder } from './wavEncoder.js';

const $=id=>document.getElementById(id);
const all=q=>document.querySelectorAll(q);
const icon=name=>`<svg aria-hidden="true" class="${name.toLowerCase()}"><use href="assets/icons.svg#${name}"/></svg>`;
const pressed=(el,on)=>el.setAttribute('aria-pressed',on);
const title=(el,label)=>{el.title=label;el.setAttribute('aria-label',label);};
all('[data-icon]').forEach(i=>i.outerHTML=icon(i.dataset.icon));
all('button[title]').forEach(b=>title(b,b.title));

const models={
    FL:['Front Left','mint',-30,2.8,0,0,1.2,80],
    FR:['Front Right','mint',30,2.8,0,0,1.2,80],
    C:['Center','blue',0,2.6,0,-.5,1.8,80],
    LFE:['Subwoofer','orange',56,3,-8,1.5,0,120],
    SL:['Surround Left','purple',-125,2.65,0,-1,2.1,90],
    SR:['Surround Right','purple',125,2.65,0,-1,2.1,90],
    BL:['Rear Left','blue',-148,2.7,0,-1,1.4,90],
    BR:['Rear Right','blue',148,2.7,0,-1,1.4,90],
    TFL:['Top Front L','orange',-56,3.05,45,-1.5,1.7,100],
    TFR:['Top Front R','orange',56,3.05,45,-1.5,1.7,100],
    M:['Mono','mint',0,2.6,0,0,0,80]
};
const layouts={
    '1.0 Mono':['M'],
    '2.0 Stereo':['FL','FR'],
    '2.1 Stereo':['FL','FR','LFE'],
    '5.1 Surround':['FL','FR','C','LFE','SL','SR'],
    '7.1.2 Atmos':Object.keys(models).slice(0,10)
};
function channel(id,layout) {
    const [name,color,az,dist,elev,trim,delay,xover]=models[id]||['Aux '+id.slice(1),'blue',150,2.7,0,0,0,80];
    const ch={id,name,color,az,dist,elev,trim,delay,xover,phase:false,muted:false,solo:false};
    if(layout==='2.0 Stereo') Object.assign(ch,{delay:0,xover:45});
    if(layout==='2.1 Stereo') Object.assign(ch,id==='LFE'?{az:0,dist:3.1,trim:2}:{delay:.4});
    if(layout==='7.1.2 Atmos' && ['SL','SR'].includes(id)) Object.assign(ch,{az:Math.sign(az)*90,elev:0});
    if(layout==='7.1.2 Atmos' && id==='LFE') Object.assign(ch,{az:77,dist:1.55,elev:-15});
    return ch;
}
function preset(layout) {
    return {layout,channels:layouts[layout].map(id=>channel(id,layout)),selected:0,mic:[0,0]};
}
const initialRoom={size:10,damping:.5,reverb:.3,rolloff:1,micGain:1,heading:0};
let state={...preset('5.1 Surround'),name:'Untitled setup',bass:true,room:{...initialRoom}};
const selected=()=>state.channels[state.selected];
const history=[],future=[];
const engine=new AudioEngine();
const scene=new RoomScene($('array-canvas'),{
    inspect(i){
        if(i<0) $('room-settings').click();
        else edit(()=>state.channels[i].solo=!state.channels[i].solo);
    },
    nudge(key){
        edit(()=>{
            const ch=selected();
            if(key==='ArrowUp'||key==='ArrowDown') ch.elev=Math.max(-15,Math.min(60,ch.elev+(key==='ArrowUp'?1:-1)));
            else ch.az=Math.max(-180,Math.min(180,ch.az+(key==='ArrowRight'?1:-1)));
        });
    },
    home:()=>view(false),select,begin:remember,update:render,zoom:n=>$('zoom-percent').textContent=n+'%'});
let volume=.75, muted=false;

function toast(text) {
    const t=$('studio-toast');
    t.textContent=text;
    t.hidden=false;
    clearTimeout(toast.timer);
    toast.timer=setTimeout(()=>t.hidden=true,2600);
}
function remember(){
    history.push(structuredClone(state));
    if(history.length>100) history.shift();
    future.length=0;
    $('undo').disabled=false;
    $('redo').disabled=true;
}
function edit(fn) {
    remember();
    fn();
    render();
}
function restore(from,to) {
    if(!from.length) return;
    to.push(state);
    state=from.pop();
    render();
}
$('undo').onclick=()=>restore(history,future);
$('redo').onclick=()=>restore(future,history);
function setPanel(panel){
    document.body.dataset.panel=panel;
    all('[data-panel]:is(button)').forEach(b=>pressed(b,b.dataset.panel===panel));
    $('setup').scrollTop=$('inspector').scrollTop=0;
}
all('nav button').forEach(b=>b.onclick=()=>setPanel(b.dataset.panel));
setPanel('setup');
function select(i) {
    state.selected=i;
    render();
    if(matchMedia('(max-width: 920px)').matches) setPanel('inspector');
    $('scene-status').textContent=selected().name+' selected';
}

// A number editor and a range share one value, including units and precision.
const controls=new Map();
function control(parent,key,label,lo,hi,step,unit,precision=0,factor=1,scope='channel') {
    const div=document.createElement('div');
    div.innerHTML=`<div class="readout"><label for="${key}">${label}</label><button class="value" title="Edit ${label}"></button></div>
        <input type="range" id="${key}" min="${lo}" max="${hi}" step="${step}">`;
    parent.append(div);
    const input=div.querySelector('input'), value=div.querySelector('button');
    const obj=()=>scope==='room'?state.room:selected();
    const sync=()=>{
        const n=obj()[key]*factor;
        input.value=n;
        input.style.setProperty('--to',100*(n-lo)/(hi-lo)+'%');
        value.textContent=n.toFixed(precision)+unit;
        input.setAttribute('aria-valuetext',value.textContent);
        value.setAttribute('aria-label',label+' '+value.textContent+', edit');
    };
    let moving=false;
    input.oninput=()=>{
        if(!moving) remember();
        moving=true;
        obj()[key]=input.valueAsNumber/factor;
        render();
    };
    input.onchange=input.onblur=()=>moving=false;
    value.onclick=()=>{
        const field=document.createElement('input');
        field.type='number';
        field.className='value';
        field.setAttribute('aria-label',label);
        Object.assign(field,{min:lo,max:hi,step,value:input.value});
        value.replaceWith(field);
        field.select();
        field.focus();
        field.onkeydown=e=>{
            if(e.key==='Escape') field.value=input.value;
            if(['Enter','Escape'].includes(e.key)) {
                e.preventDefault();e.stopPropagation();field.blur();value.focus();
            }
        };
        field.onblur=()=>{
            field.replaceWith(value);
            if(field.value && field.value!==input.value) edit(()=>{
                input.value=field.value;
                obj()[key]=input.valueAsNumber/factor;
            });
        };
    };
    controls.set(key,sync);
    sync();
}
control($('position'),'az','Azimuth',-180,180,1,'°');
control($('position'),'dist','Distance',.8,5.5,.01,' m',2);
control($('position'),'elev','Elevation',-15,60,1,'°');
control($('calibration'),'trim','Gain',-12,6,.5,' dB',1);
control($('calibration'),'delay','Delay',0,20,.1,' ms',1);
control($('calibration'),'xover','Crossover',40,200,5,' Hz');
control($('room-controls'),'size','Room size',2,20,.5,' m',1,1,'room');
control($('room-controls'),'damping','Wall damping',0,100,1,'%',0,100,'room');
control($('room-controls'),'reverb','Reverb mix',0,100,1,'%',0,100,'room');

function channels() {
    const list=$('channel-list');
    const solo=state.channels.some(c=>c.solo);
    if(list.children.length!==state.channels.length) {
        list.replaceChildren();
        state.channels.forEach((ch,i)=>{
            const row=document.createElement('div');
            row.innerHTML='<button class="pick"><span class="badge"></span><span></span></button><button class="icon mute"></button><button class="solo">S</button>';
            const [pick,mute,solo]=row.children;
            pick.onclick=()=>select(i);
            mute.onclick=()=>edit(()=>state.channels[i].muted=!state.channels[i].muted);
            solo.onclick=()=>edit(()=>state.channels[i].solo=!state.channels[i].solo);
            list.append(row);
        });
    }
    state.channels.forEach((ch,i)=>{
        const row=list.children[i], active=i===state.selected;
        row.className='channel'+(active?' active':'')+(ch.muted || solo&&!ch.solo?' dim':'');
        row.style.setProperty('--color','var(--'+ch.color+')');
        const [pick,mute,only]=row.children;
        pick.firstChild.textContent=ch.id;
        pick.lastChild.textContent=ch.name;
        pressed(pick,active);
        title(mute,(ch.muted?'Unmute ':'Mute ')+ch.name);
        title(only,'Solo '+ch.name);
        pressed(mute,ch.muted);
        pressed(only,ch.solo);
        if(mute.dataset.muted!==String(ch.muted)){
            mute.innerHTML=icon(ch.muted?'VolumeX':'Volume2');
            mute.dataset.muted=ch.muted;
        }
    });
}
$('spatial').onclick=()=>edit(()=>{
    state.spatial=state.spatial===false;
    toast(state.spatial?'3D headphones · Listen from the microphone':'Stereo panning');
});
function render(){
    const spatial=state.spatial!==false;
    pressed($('spatial'),spatial);
    $('spatial').lastElementChild.textContent=spatial?'3D Audio':'Stereo';
    title($('spatial'),spatial?'Binaural headphones active · Switch to stereo':'Enable 3D headphone audio');
    const ch=selected();
    $('project-name').firstChild.textContent=state.name;
    $('undo').disabled=!history.length;
    $('redo').disabled=!future.length;
    $('btn-add-speaker').disabled=state.channels.length>=10;
    $('layout-name').textContent=state.layout;
    $('channel-count').textContent=state.channels.length;
    $('channel-index').textContent='Channel '+String(state.selected+1).padStart(2,'0');
    $('channel-name').textContent=ch.name;
    $('thumbnail').style.setProperty('--color','var(--'+ch.color+')');
    thumbnail($('thumbnail'),ch);
    $('btn-phase-toggle').setAttribute('aria-checked',ch.phase);
    $('btn-bass-toggle').setAttribute('aria-checked',state.bass);
    channels();
    controls.forEach(sync=>sync());
    scene.state=state;
    scene.draw();
    engine.update(state,muted?0:volume);
}
$('btn-phase-toggle').onclick=()=>edit(()=>selected().phase=!selected().phase);
$('btn-bass-toggle').onclick=()=>edit(()=>state.bass=!state.bass);
$('btn-auto-align').onclick=()=>edit(()=>{
    const distances=state.channels.map(ch=>{
        const [x,z,y]=locationOf(ch);
        return Math.hypot(x-state.mic[0],z-state.mic[1],y);
    });
    const far=Math.max(...distances);
    state.channels.forEach((ch,i)=>ch.delay=Math.min(20,Math.round((far-distances[i])/.0343)/10));
    toast('Aligned channel delays to the microphone');
});
$('btn-add-speaker').onclick=()=>{
    edit(()=>{
        const id=Array.from({length:10},(_,i)=>'A'+(i+1)).find(id=>!state.channels.some(ch=>ch.id===id));
        const ch=channel(id);
        const gap=a=>Math.min(...state.channels.map(c=>1-Math.cos((c.az-a)*Math.PI/180)));
        ch.az=Array.from({length:36},(_,i)=>i*10-180).sort((a,b)=>gap(b)-gap(a))[0];
        state.channels.push(ch);
        state.layout='Custom';
        state.selected=state.channels.length-1;
    });
    $('channel-list').lastChild.scrollIntoView({block:'nearest'});
    select(state.selected);
};
$('reset-position').onclick=()=>edit(()=>{
    const {az,dist,elev}=channel(selected().id,state.layout);
    Object.assign(selected(),{az,dist,elev});
});
$('reset-setup').onclick=()=>edit(()=>{
    Object.assign(state,preset(layouts[state.layout]?state.layout:'5.1 Surround'));
    toast('Speaker layout reset');
});

function view(top){
    scene.reset(top);
    pressed($('view-top'),top);
    pressed($('view-3d'),!top);
    $('orbit-hint').hidden=top;
}
$('view-3d').onclick=()=>view(false);
$('view-top').onclick=()=>view(true);
$('btn-reset-view').onclick=()=>view(false);
$('zoom-out').onclick=()=>scene.magnify(scene.zoom-.1);
$('zoom-in').onclick=()=>scene.magnify(scene.zoom+.1);
$('zoom-percent').onclick=()=>scene.magnify(1);
for(const key of ['grid','waves','walls']) $(key).onclick=()=>{
    scene[key]=!scene[key];
    pressed($(key),scene[key]);
    scene.draw();
};
$('expand').onclick=()=>{
    const on=document.body.classList.toggle('expanded');
    pressed($('expand'),on);
    $('expand').innerHTML=icon(on?'Minimize':'Maximize');
    title($('expand'),on?'Exit expanded view (F)':'Expand room (F)');
};
function theme(light){
    document.documentElement.classList.toggle('light',light);
    $('btn-theme-toggle').innerHTML=icon(light?'Moon':'Sun');
    title($('btn-theme-toggle'),light?'Switch to dark theme':'Switch to light theme');
    scene.draw();
    waveform();
}
$('btn-theme-toggle').onclick=()=>theme(!document.documentElement.classList.contains('light'));


// Transport and waveform. Cache peak samples so playback doesn't rescan a file.
const clock=t=>Math.floor(t/60)+':'+String(Math.floor(t%60)).padStart(2,'0');
let peaks=[], lastBuffer, frame, lastFrame=0;
function waveform(){
    const canvas=$('waveform-canvas'), c=canvas.getContext('2d');
    const w=canvas.clientWidth,h=canvas.clientHeight;
    const ratio=devicePixelRatio;
    if(canvas.width!==Math.round(w*ratio)||canvas.height!==Math.round(h*ratio)){
        canvas.width=Math.round(w*ratio);canvas.height=Math.round(h*ratio);
    }
    c.setTransform(ratio,0,0,ratio,0,0);
    const n=Math.max(1,Math.floor(w/4));
    if(peaks.length!==n || lastBuffer!==engine.buffer){
        lastBuffer=engine.buffer;
        const data=lastBuffer.getChannelData(0);
        peaks=Array.from({length:n},(_,i)=>{
            const start=Math.floor(i*data.length/n), end=Math.floor((i+1)*data.length/n);
            let peak=0;
            for(let j=start;j<end;j++) peak=Math.max(peak,Math.abs(data[j]));
            return peak;
        });
        const high=Math.max(...peaks)||1;
        peaks=peaks.map(v=>Math.pow(v/high,engine.type==='pink'?2.2:1));
    }
    const style=getComputedStyle(document.documentElement);
    const accent=style.getPropertyValue('--accent');
    const x=w*engine.time/engine.buffer.duration;
    c.clearRect(0,0,w,h);
    peaks.forEach((v,i)=>{
        const height=Math.max(2,v*h*.94);
        c.fillStyle=i*w/n<x?accent:document.documentElement.classList.contains('light')?'#8695a2':'#636c79';
        c.beginPath(); c.roundRect(i*w/n,(h-height)/2,2.4,height,1.2);c.fill();
    });
    c.fillStyle=accent;
    c.fillRect(Math.min(x,w-2),0,2,h);
    $('seek').value=engine.time;
    $('current').textContent=clock(engine.time);
}
new ResizeObserver(waveform).observe($('waveform-canvas'));
const meterBars=all('#meters .meter span');
function progress(t=0){
    if(engine.source) frame=requestAnimationFrame(progress);
    if(t && t-lastFrame<32) return;
    lastFrame=t;
    waveform();
    const levels=engine.source?engine.levels():[0,0];
    levels.forEach((r,i)=>{
        const db=20*Math.log10(r);
        const off=Math.min(100,Math.max(0,-db/.6))+'%';
        meterBars[i].style.setProperty('--off',off);
        if($('level-'+i)){
            $('level-'+i).style.setProperty('--off',off);
            $('db-'+i).textContent=(r?db.toFixed(1):'−∞')+' dB';
        }
    });
    if(!t || (scene.waves && !matchMedia('(prefers-reduced-motion: reduce)').matches))
        scene.draw(t*.002,Math.min(1,(levels[0]+levels[1])*6));
}
function player(){
    cancelAnimationFrame(frame);
    $('play-btn').innerHTML=icon(engine.source?'Pause':'Play');
    title($('play-btn'),engine.source?'Pause (Space)':'Play (Space)');
    $('track').textContent=engine.name;
    $('source-description').textContent=engine.type==='file'?'Local audio':'Test signal';
    $('duration').textContent=clock(engine.buffer.duration);
    $('seek').max=engine.buffer.duration;
    progress();
}
engine.ended=player;
$('play-btn').onclick=async()=>{
    try{
        if(engine.source) engine.stop(true);
        else await engine.play();
        player();
    }catch{toast('Audio playback unavailable. Check your output device.');}
};
$('stop-btn').onclick=()=>{engine.stop();player();};
$('loop').onclick=()=>{
    engine.loop=!engine.loop;
    if(engine.source) engine.source.loop=engine.loop;
    pressed($('loop'),engine.loop);
};
$('seek').oninput=async()=>{await engine.seek($('seek').valueAsNumber);player();};
function setVolume(){
    const v=muted?0:volume;
    $('volume').value=Math.round(v*100);
    $('volume-value').textContent=$('volume').value+'%';
    $('volume').style.setProperty('--to',$('volume-value').textContent);
    $('mute').innerHTML=icon(!v?'VolumeX':v<.5?'Volume1':'Volume2');
    title($('mute'),v?'Mute output (M)':'Unmute output (M)');
    engine.update(state,v);
}
$('mute').onclick=()=>{if(!volume) {volume=.75;muted=false;} else muted=!muted;setVolume();};
$('volume').oninput=()=>{volume=$('volume').valueAsNumber/100;muted=false;setVolume();};
let sourceRequest = 0;
$('upload').onclick=()=>$('file-input').click();
async function load(file){
    if(!file) return;
    const request = ++sourceRequest;
    try{
        $('source-description').textContent='Loading…';
        await engine.init();
        const buffer=await engine.ctx.decodeAudioData(await file.arrayBuffer());
        if(request!==sourceRequest) return;
        engine.setSignal('file',buffer,file.name);
    }catch{
        if(request!==sourceRequest) return;
        toast('Could not read this audio file. Try a WAV or MP3.');
    }
    player();
}
$('file-input').onchange=e=>{load(e.target.files[0]);e.target.value='';};
window.ondragover=e=>{e.preventDefault();$('file-overlay').hidden=false;};
window.ondragleave=e=>{if(!e.relatedTarget) $('file-overlay').hidden=true;};
window.ondrop=e=>{e.preventDefault();$('file-overlay').hidden=true;load(e.dataTransfer.files[0]);};

const saveKey='acoustic-room-setup-v1';
try{
    const saved=JSON.parse(localStorage.getItem(saveKey));
    if(saved?.channels?.[saved.selected]) state={...saved,room:{...initialRoom,...saved.room}};
}catch{}
render();
setVolume();
theme(new URLSearchParams(location.search).get('theme')==='light');
player();



let opener;
function closeMenu(){
    if(!opener) return;
    $(opener.dataset.menu).hidden=true;
    opener.setAttribute('aria-expanded','false');
    opener=null;
}
function fillMenu(menu){
    if(menu.id==='export-popover') return;
    menu.replaceChildren();
    function item(symbol,label,run,on,disabled=false){
        const b=document.createElement('button');
        b.innerHTML=icon(symbol)+label+(on?icon('Check'):'');
        if(on!==undefined) pressed(b,on);
        b.disabled=disabled;
        b.onclick=run;
        menu.append(b);
    }
    if(menu.id==='layouts'){
        for(const name of Object.keys(layouts))
            item('Layers3',name,()=>edit(()=>Object.assign(state,preset(name))),state.layout===name);
    }else if(menu.id==='signals'){
        for(const [type,name] of Object.entries(signals))
            item('AudioLines',name,()=>{
                sourceRequest++;
                engine.setSignal(type);
                player();
            },engine.type===type);
        item('Upload','Load audio file',()=>$('upload').click());
    }else if(menu.id==='edit-menu'){
        item('RotateCcw','Reset channel',()=>edit(()=>Object.assign(selected(),channel(selected().id,state.layout))));
        item('Trash2','Remove channel',()=>edit(()=>{
            state.channels.splice(state.selected,1);
            state.selected=Math.min(state.selected,state.channels.length-1);
            state.layout='Custom';
        }),undefined,state.channels.length===1);
    }else{
        for(const [symbol,label,id] of [
            ['Pencil','Rename setup','project-name'],['Save','Save setup','save'],['Undo2','Undo','undo'],['Redo2','Redo','redo'],
            ['Sun','Change theme','btn-theme-toggle'],['Activity','Output levels','meters'],['CircleHelp','Studio guide','help']
        ]) item(symbol,label,()=>$(id).click(),undefined,$(id).disabled);
    }
}
all('[data-menu]').forEach(button=>{
    button.setAttribute('aria-controls',button.dataset.menu);
    button.setAttribute('aria-expanded','false');
    button.onclick=()=>{
        const open=opener===button;
        closeMenu();
        if(open) return;
        opener=button;
        button.setAttribute('aria-expanded','true');
        const menu=$(button.dataset.menu);
        fillMenu(menu);
        menu.hidden=false;
        const r=button.getBoundingClientRect();
        menu.style.left=Math.max(6,Math.min(innerWidth-menu.offsetWidth-6,r.left))+'px';
        menu.style.top=Math.max(6,r.bottom+menu.offsetHeight+12>innerHeight?r.top-menu.offsetHeight-6:r.bottom+6)+'px';
        menu.querySelector('button:enabled')?.focus({preventScroll:true});
    };
});
document.addEventListener('click',e=>{
    if(e.target.closest('.menu button')) opener?.focus({preventScroll:true});
    if(!e.target.closest('[data-menu]')) closeMenu();
},true);
window.addEventListener('resize',closeMenu);
all('.rail').forEach(rail=>rail.addEventListener('scroll',closeMenu));
const dialog=document.querySelector('dialog'), body=$('dialog-body');
function modal(name,html){
    $('dialog-title').textContent=name;
    body.innerHTML=html;
    dialog.showModal();
}
$('dismiss').onclick=()=>dialog.close();
dialog.onclose=()=>{
    controls.delete('rolloff');
    controls.delete('micGain');controls.delete('heading');
    body.replaceChildren();
};
title($('save'),'Save setup in this browser');
$('save').onclick=()=>{
    try{
        localStorage.setItem(saveKey,JSON.stringify(state));
        toast('Setup saved in this browser');
    }catch{toast('Storage unavailable. Download your setup from Export.');}
};
$('project-name').onclick=()=>{
    modal('Rename setup','<form><input aria-label="Setup name" maxlength="48" required><button class="primary">Rename</button></form>');
    const field=body.querySelector('input');
    field.value=state.name;
    field.select();
    field.focus();
    field.form.onsubmit=e=>{
        e.preventDefault();
        if(field.value.trim()) edit(()=>state.name=field.value.trim());
        dialog.close();
    };
};
$('room-settings').onclick=()=>{
    modal('Room settings','<div class="controls"></div><button class="outline">Center microphone</button><button class="outline">Reset room settings</button>');
    const group=body.firstChild;
    control(group,'heading','Listening direction',-180,180,1,'°',0,1,'room');
    control(group,'rolloff','Distance rolloff',.5,3,.1,'×',1,1,'room');
    control(group,'micGain','Microphone gain',0,200,5,'%',0,100,'room');
    group.nextSibling.onclick=()=>edit(()=>state.mic=[0,0]);
    body.lastChild.onclick=()=>edit(()=>state.room={...initialRoom});
};
$('meters').onclick=()=>{
    modal('Output levels',['Left','Right'].map((name,i)=>'<div class="level">'+name+'<span class="meter"><span id="level-'+i+'"></span></span><span id="db-'+i+'">−∞ dB</span></div>').join(''));
};
$('help').onclick=()=>modal('Studio guide',
    '<p>Drag speakers or the microphone to reposition them. Drag the floor or use arrow keys to orbit. Shift-drag a speaker vertically to change elevation. Double-click a speaker to solo it or the microphone for settings. Pinch or scroll to zoom. Select a channel to adjust it, or click a slider value to type a number.</p>'+
    '<p>Use S to solo a channel. Auto-align adjusts delays using the microphone position. With 3D Audio on, use headphones. Your ears are at the microphone, facing 0° by default. Turn in Room settings. Orbiting only changes the view. Solo one speaker and drag it during playback to hear its position. The room is simulated.</p>'+
    '<p>Save setup stores one layout in this browser. Audio files stay on your device.</p>'+
    '<div class="shortcuts">Play or pause<kbd>Space</kbd>Select channel<kbd>1 – 9, 0</kbd>Mute output<kbd>M</kbd>Reset view<kbd>R</kbd>Expand room<kbd>F</kbd>Undo / redo<kbd>Ctrl Z / Ctrl Shift Z</kbd>Save setup<kbd>Ctrl S</kbd></div>');
const filename=()=>state.name.replace(/[^a-z0-9_-]+/gi,'-').replace(/^-+|-+$/g,'')||'AcousticRoom';
const json=()=>JSON.stringify(state,null,2);
$('export-json').onclick=()=>new WavEncoder().downloadBlob(new Blob([json()],{type:'application/json'}),filename()+'.json');
$('btn-copy-json').onclick=async()=>{
    try{await navigator.clipboard.writeText(json());toast('Setup copied to clipboard');}
    catch{toast('Clipboard unavailable. Use Download setup.');}
};
$('btn-open-report').onclick=()=>{
    modal('Calibration report','<p></p><div class="table-wrap"><table><thead><tr><th>Channel</th><th>Azimuth</th><th>Distance</th><th>Elevation</th><th>Gain</th><th>Delay</th><th>Crossover</th><th>Phase</th></tr></thead><tbody></tbody></table></div><button class="outline">Download setup</button>');
    body.firstChild.textContent=state.name+' · '+state.layout+' · '+state.room.size+' m room · Simulated settings';
    for(const ch of state.channels){
        const row=body.querySelector('tbody').insertRow();
        for(const val of [ch.id,ch.az+'°',ch.dist.toFixed(2)+' m',ch.elev+'°',ch.trim+' dB',ch.delay+' ms',ch.xover+' Hz',ch.phase?'180°':'0°'])
            row.insertCell().textContent=val;
    }
    body.lastChild.onclick=()=>$('export-json').click();
};
$('export-audio').onclick=()=>{
    modal('Export WAV','<form><p>'+(state.spatial===false?'Stereo':'Binaural stereo')+' · 44.1 kHz · 16-bit. Renders from the beginning using the current mix, output volume and loop setting.</p><label>Duration in seconds (1–30)<input type="number" required min="1" max="30" value="10"></label><p role="status"></p><button class="primary">Download WAV</button></form>');
    const form=body.firstChild;
    form.onsubmit=async e=>{
        e.preventDefault();
        const status=form.querySelector('[role=status]');
        if(!engine.volume || !state.room.micGain || !state.channels.some(c=>!c.muted&&(c.solo||!state.channels.some(s=>s.solo)))){
            status.textContent='Output is silent. Check volume, gain, mute and solo settings.';
            return;
        }
        form.lastChild.disabled=true;
        status.textContent='Rendering audio…';
        try{
            await engine.exportWAV(form.querySelector('input').valueAsNumber,filename());
            if(form.isConnected) dialog.close();
        }catch{status.textContent='Could not render audio. Try a shorter duration.';}
        finally{form.lastChild.disabled=false;}
    };
};
document.addEventListener('keydown',e=>{
    if(dialog.open || e.target.matches('input:not([type=range])') || e.altKey) return;
    const key=e.key.toLowerCase();
    if(opener){
        if(key==='escape'){opener.focus();closeMenu();return;}
        if(key==='tab') {closeMenu();return;}
        if(['arrowup','arrowdown'].includes(key)){
            e.preventDefault();
            const buttons=[...$(opener.dataset.menu).querySelectorAll('button:enabled')];
            buttons[(buttons.indexOf(e.target)+(key==='arrowup'?-1:1)+buttons.length)%buttons.length].focus();
            return;
        }
    }
    const cmd=e.ctrlKey||e.metaKey;
    if(!cmd && /^\d$/.test(key)){
        const i=(Number(key)||10)-1;
        if(state.channels[i]) select(i);
        return;
    }
    if(key===' ' && e.target.closest('button')) return;
    const id=cmd?{s:'save',z:e.shiftKey?'redo':'undo',y:'redo'}[key]:
        {m:'mute',f:'expand',r:'btn-reset-view','?':'help',' ':'play-btn',escape:document.body.classList.contains('expanded')?'expand':null}[key];
    if(id){e.preventDefault();closeMenu();if(!e.repeat) $(id).click();}
});




$('inspect-model').onclick=()=>{
    const ch=selected();
    modal(ch.name+' · 3D model','<canvas id="model" width="720" height="720" tabindex="0" aria-label="Rotate speaker using arrow keys or dragging"></canvas><p>Drag or use arrow keys to rotate the model.</p><button class="outline">Reset angle</button>');
    const canvas=$('model');
    let yaw,pitch,drag;
    const draw=()=>{
        pitch=Math.max(-1.55,Math.min(1.55,pitch));
        thumbnail(canvas,ch,yaw,pitch);
    };
    const reset=()=>{yaw=-28;pitch=.32;draw();};
    canvas.onpointerdown=e=>{
        canvas.setPointerCapture(e.pointerId);
        drag={x:e.clientX,y:e.clientY,yaw,pitch};
    };
    canvas.onpointermove=e=>{
        if(!drag)return;
        yaw=drag.yaw-(e.clientX-drag.x)*.8;
        pitch=drag.pitch+(e.clientY-drag.y)*.012;
        draw();
    };
    canvas.onlostpointercapture=()=>drag=null;
    canvas.onkeydown=e=>{
        if(!e.key.startsWith('Arrow'))return;
        e.preventDefault();
        yaw+=e.key==='ArrowLeft'?10:e.key==='ArrowRight'?-10:0;
        pitch+=e.key==='ArrowUp'?.1:e.key==='ArrowDown'?-.1:0;
        draw();
    };
    body.lastChild.onclick=reset;
    reset();
    canvas.focus({preventScroll:true});
};
