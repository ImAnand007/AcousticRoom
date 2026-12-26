import {cabinet,capsule,enclosure} from './geometry.js';
const {sin, cos, PI, abs, hypot, min, max} = Math;
const deg = PI / 180;
const clamp = (v, a, b) => min(b, max(a, v));
const dark = {mint:'#60f3bf', blue:'#75b7ff', purple:'#b297ff', orange:'#ffac69', mic:'#eff5ff'};
const day = {mint:'#00785c', blue:'#1568b0', purple:'#764ec8', orange:'#aa5000', mic:'#182d37'};

export function locationOf(ch) {
    const d = ch.dist * cos(ch.elev * deg);
    return [d*sin(ch.az*deg), -d*cos(ch.az*deg), ch.dist*sin(ch.elev*deg)];
}

function path(c, pts, color, width=1) {
    c.beginPath();
    for (const [x,y] of pts) c.lineTo(x,y);
    c.strokeStyle = color;
    c.lineWidth = width;
    c.stroke();
}

function box(c, x,y,w,h,r,fill,stroke,weight=1) {
    c.beginPath();
    c.roundRect(x,y,w,h,r);
    c.fillStyle=fill;
    c.fill();
    if (stroke) {
        c.lineWidth=weight;
        c.strokeStyle=stroke;
        c.stroke();
    }
}

function oval(c,x,y,r,h,color,stroke,weight=1) {
    c.beginPath();
    c.ellipse(x,y,r,h,0,0,PI*2);
    if (color) { c.fillStyle=color; c.fill(); }
    if (stroke) { c.strokeStyle=stroke; c.lineWidth=weight; c.stroke(); }
}

function fade(g, colors) {
    colors.forEach((s,i)=>g.addColorStop(i/(colors.length-1),s));
    return g;
}

function light(c,x,y,w,h,color) {
    c.save();
    c.translate(x,y);
    c.scale(w,h);
    oval(c,0,0,1,1,fade(c.createRadialGradient(0,0,0,0,0,1), [color,color.slice(0,7)+'00']));
    c.restore();
}

export function thumbnail(canvas,ch,angle=-28,tilt=.32){
    const c=canvas.getContext('2d'), size=canvas.width;
    c.clearRect(0,0,size,size);
    c.save();
    c.scale(size/112,size/112);
    const project=(x,z,y)=>[56+89*x,56+89*(z*sin(tilt)-(y-(ch.id==='LFE'?.305:.44))*cos(tilt))];
    light(c,56,93,48,10,dark[ch.color]+'40');
    cabinet(c,project,{ch:{...ch,az:angle},x:0,y:0,z:0,color:dark[ch.color]},1,false,0);
    c.restore();
}

export class RoomScene {
    constructor(canvas, actions) {
        this.canvas=canvas;
        this.ctx=canvas.getContext('2d');
        this.actions=actions;
        this.walls=this.grid=this.waves=true;
        this.top=false;
        this.zoom=1;
        this.yaw=0;
        this.pitch=.65;
        this.hits=[];
        this.events();
        new ResizeObserver(()=>this.draw()).observe(canvas);
        document.fonts.ready.then(()=>this.draw());
    }

    reset(top=false) {
        this.top=top;
        this.zoom=1;
        this.yaw=0;
        this.pitch=top?PI/2:.65;
        this.draw();
    }

    magnify(z) {
        this.zoom=clamp(z,.45,2.5);
        this.draw();
    }

    // Perspective projection and its inverse on a horizontal plane for dragging.
    project(x,z,y=0) {
        const u=x*cos(this.yaw)-z*sin(this.yaw);
        const v=z*cos(this.yaw)+x*sin(this.yaw);
        const k=this.scale/max(.03,1-(v*cos(this.pitch)+y*sin(this.pitch))*this.perspective);
        return [this.cx+u*k, this.cy+(v*sin(this.pitch)-y*cos(this.pitch))*k,k];
    }

    unproject(px,py,y) {
        const a=(py-this.cy)/this.scale;
        const v=(a*(1-y*sin(this.pitch)*this.perspective)+y*cos(this.pitch))/(sin(this.pitch)+a*cos(this.pitch)*this.perspective);
        const u=(px-this.cx)/this.scale*(1-(v*cos(this.pitch)+y*sin(this.pitch))*this.perspective);
        return [u*cos(this.yaw)+v*sin(this.yaw),v*cos(this.yaw)-u*sin(this.yaw)];
    }

    draw(time=0, power=0) {
        if (!this.state) return;
        const c=this.ctx, w=this.canvas.clientWidth,h=this.canvas.clientHeight;
        if(!w || !h) return;
        const dpr=min(devicePixelRatio,2);
        if (this.canvas.width!==Math.round(w*dpr) || this.canvas.height!==Math.round(h*dpr)) {
            this.canvas.width=Math.round(w*dpr);
            this.canvas.height=Math.round(h*dpr);
        }
        c.setTransform(dpr,0,0,dpr,0,0);
        const isDay=document.documentElement.classList.contains('light');
        const palette=isDay?day:dark;
        this.cx=w*.5;
        const tall=this.state.layout==='7.1.2 Atmos';
        this.cy=h*(this.top?.51:tall?.59:.52);
        this.scale=min(w/7.75,(h-88)/(this.top?7.7:tall?7.1:5.85))*this.zoom;
        this.scale=max(15,this.scale);
        this.perspective=this.top?0:1/12;
        const p=(...args)=>this.project(...args);
        const line=isDay?'#40536a':'#9bb0c5';
        const text=isDay?'#546980':'#8997a7';
        const s=this.scale;
        c.fillStyle=isDay?'#e7ecf1':'#0b0d11';
        c.fillRect(0,0,w,h);
        light(c,this.cx,this.cy,w*.73,h*.66,isDay?'#fffffffa':'#1d2733dc');
        c.textAlign='center';
        c.textBaseline='middle';
        c.font='500 11px Inter, sans-serif';
        if(this.grid) {
            c.save();
            for(let i=-28;i<=28;i++){
                const a=i*.5;
                const color=line+(i%2?'0d':'18');
                path(c,[p(a,-18),p(a,8)],color);
                if(a<=8) path(c,[p(-18,a),p(18,a)],color);
            }
            const fog=isDay?'#e7ecf1':'#0b0d11';
            c.fillStyle=fade(c.createLinearGradient(0,0,0,h),[fog,fog+'33',fog+'00',fog+'33',fog]);
            c.fillRect(0,0,w,h);
            c.restore();
        }

        if(this.walls && !this.top) enclosure(c,p,this.state.room.size,this.yaw,isDay);
        const polar=(a,r)=>p(sin(a)*r,-cos(a)*r);
        const ring=(r,stroke,width=1)=>{
            const pts=[];
            for(let i=0;i<=180;i++) pts.push(polar(i*deg*2,r));
            path(c,pts,stroke,width);
        };
        if(this.grid) {
            for(const r of [1,2,3]) ring(r,line+'36');
            ring(3.1,line+'5c');
            for(let i=0;i<360;i+=2) {
                const size=i%30===0?.14:i%10===0?.09:.045;
                path(c,[polar(i*deg,3.1),polar(i*deg,3.1+size)],line+(i%10?'50':'b0'));
            }
            c.fillStyle=text;
            for(const a of [0,90,180,-90]) {
                const [x,y]=polar(a*deg,3.48);
                c.fillText(a+'°',x,y);
            }
            c.setLineDash([3,6]);
            for (const a of [0,90]) path(c,[polar(a*deg,3.1),polar((a+180)*deg,3.1)],line+'54');
            c.setLineDash([]);
        }

        const {channels,selected,mic}=this.state;
        const anySolo=channels.some(ch=>ch.solo);
        const items=channels.map((ch,i)=>{
            const [x,z,y]=locationOf(ch);
            const muted=ch.muted || (anySolo && !ch.solo);
            return {ch,i,x,z,y,muted,color:muted?text:palette[ch.color],foot:p(x,z),point:p(x,z,y)};
        });
        const center=p(...mic);
        if(this.waves) {
            // Interference contours, displaced vertically to show the wavefront.
            const [mx,mz]=mic;
            for(let j=0;j<36;j++) {
                const r=.39+j*.063;
                const pts=[];
                for(let i=0;i<=200;i++){
                    const a=i*PI/100;
                    const amp=(.15+power*.22)*sin(j*PI/36);
                    const y=amp*(sin(6*a+4*r-time)+.6*cos(9*a-5*r+time)+.5*sin(13*a+2*r+time));
                    pts.push(p(mx+sin(a)*r,mz-cos(a)*r,y));
                }
                c.globalAlpha=(.11+.22*sin(j*PI/36))*(1-j/40);
                path(c,pts,palette.mint,.9);
            }
            c.globalAlpha=1;
        }
        for(const it of items) {
            const [x,y,k]=it.foot;
            const active=it.i===selected;
            c.setLineDash(active?[]:[4,5]);
            path(c,[center,it.foot],it.color+(active?'cf':'75'),active?1.7:1.2);
            c.setLineDash([]);
            if(this.waves && power && !it.muted){
                const t=(time*.72+it.ch.delay*.01)%1;
                const [px,py]=p(it.x+(mic[0]-it.x)*t,it.z+(mic[1]-it.z)*t,it.y*(1-t));
                light(c,px,py,10,10,it.color+'bb');
                oval(c,px,py,2+power,2+power,it.color);
            }
            if(it.y) path(c,[it.point,it.foot],it.color+'99');
            light(c,x,y,k*.88,k*.88*sin(this.pitch),it.color+(active?'64':'30'));
            const r=k*(it.ch.id==='LFE'?.45:.39);
            oval(c,x,y,r,r*sin(this.pitch),it.color+'15',it.color+(active?'fa':'aa'),active?2:1.25);
            if(active) oval(c,x,y,r+5,(r+5)*sin(this.pitch),null,it.color+'65',1);
            light(c,x,y,r,r*.53,'#000000df');
        }
        if(this.state.spatial!==false){
            const angle=(this.state.room.heading||0)*deg;
            const point=(a,d)=>p(mic[0]+d*sin(a),mic[1]-d*cos(a),.04);
            path(c,[point(angle-.22,.38),point(angle,.58),point(angle+.22,.38)],palette.mint,2.5);
        }
        items.push({i:-1,color:palette.mic,foot:center,point:center,y:0});
        this.hits=[];
        const labels=[];
        for(const it of items.sort((a,b)=>a.point[2]-b.point[2])){
            const [x,y,k]=it.point;
            const active=it.i===selected, isMic=it.i===-1;


            const scale=this.top?.7:tall?.77:.96;
            c.save();
            if(it.muted)c.globalAlpha=.52;
            if(this.hover===it.i){c.shadowColor=it.color;c.shadowBlur=7;}
            const vertices=isMic?capsule(c,p,mic,scale):cabinet(c,p,it,scale,active,it.muted?0:power);
            c.restore();
            const height=y-min(...vertices.map(v=>v[1]));
            const bottom=max(...vertices.map(v=>v[1]));
            const hit={i:it.i,x,y,bottom,width:max(15,...vertices.map(v=>abs(x-v[0]))),height,position:it.point};
            this.hits.push(hit);
            labels.push({it,hit,active,isMic});
        }
        // Place tags after depth sorting, avoiding cabinets at oblique angles.
        const placed=[];
        for(const {it,hit,active,isMic} of labels){
            const {x,y,bottom,height}=hit;
            const label=isMic?'MIC':it.ch.id;
            let ly=isMic?bottom+21:y-height-(w<500?13:17);
            const bw=(label.length===3?40:32)*(w<500?.76:1);
            const bh=w<500?19:22;
            const options=[ly,ly-7,bottom+16,y-height-17,ly-24,ly+24];
            ly=options.find(v=>v>10 && v<h-10 &&
                !this.hits.some(o=>abs(x-o.x)<o.width+bw/2 && v>o.y-o.height-bh/2 && v<o.bottom+bh/2) &&
                !placed.some(o=>abs(x-o.x)<bw+3 && abs(v-o.ly)<bh+3))??ly;
            hit.ly=ly;
            placed.push(hit);
            const color=it.color;
            box(c,x-bw/2,ly-bh/2,bw,bh,6,active?color:isDay?'#ffffffee':'#151a21f0',active?color:color+'66');
            c.fillStyle=active?(isDay?'white':'#0b1d19'):color;
            c.font='650 '+(w<500?10:11)+'px Inter,sans-serif';
            c.fillText(label,x,ly+.5);
        }
        this.actions.zoom(Math.round(this.zoom*100));
    }

    events() {
        const el=this.canvas;
        let drag, pinch;
        const fingers=new Map();
        const span=()=>{
            const [a,b]=fingers.values();
            return hypot(a.x-b.x,a.y-b.y);
        };
        el.ondblclick=e=>{
            const obj=hit(e.offsetX,e.offsetY);
            if(obj)this.actions.inspect(obj.i);
            else this.actions.home();
        };
        el.onkeydown=e=>{
            if(!e.key.startsWith('Arrow'))return;
            e.preventDefault();
            if(e.shiftKey)this.actions.nudge(e.key);
            else if(!this.top){
                this.yaw+=e.key==='ArrowRight'?.14:e.key==='ArrowLeft'?-.14:0;
                this.pitch=clamp(this.pitch+(e.key==='ArrowUp'?.1:e.key==='ArrowDown'?-.1:0),.23,1.42);
                this.draw();
            }
        };
        const hit=(x,y)=>this.hits.findLast(o=>abs(x-o.x)<20 && abs(y-o.ly)<12) || this.hits.findLast(o=>abs(x-o.x)<o.width && y>=o.y-o.height && y<o.bottom+6);
        el.onpointerdown=e=>{
            if(e.button!==0)return;
            fingers.set(e.pointerId,{x:e.clientX,y:e.clientY});
            el.setPointerCapture(e.pointerId);
            if(fingers.size>=2){
                drag=null;
                pinch={distance:max(1,span()),zoom:this.zoom};
                return;
            }
            const {offsetX:x,offsetY:y}=e, obj=hit(x,y);
            el.setPointerCapture(e.pointerId);
            if(obj && obj.i>=0) this.actions.select(obj.i);
            drag={obj,x,y,lift:e.shiftKey,start:this.state.channels[obj?.i]?.elev,id:e.pointerId,yaw:this.yaw,pitch:this.pitch};
            el.style.cursor='grabbing';
        };
        el.onpointermove=e=>{
            const x=e.offsetX, y=e.offsetY;
            if(fingers.has(e.pointerId))fingers.set(e.pointerId,{x:e.clientX,y:e.clientY});
            if(pinch && fingers.size>=2){
                this.magnify(pinch.zoom*span()/pinch.distance);
                return;
            }
            if(!drag) {
                const hover=hit(x,y);
                if(this.hover!==hover?.i){this.hover=hover?.i;this.draw();}
                el.title=hover?(hover.i<0?'Drag microphone · Double-click for settings':'Drag to move · Shift-drag for height · Double-click to solo'):'';
                el.style.cursor=hover?'move':this.top?'default':'grab';
                return;
            }
            if(e.pointerId!==drag.id) return;
            const dx=x-drag.x,dy=y-drag.y;
            if(!drag.moved && hypot(dx,dy)<3) return;
            if(drag.obj) {
                if(!drag.moved) this.actions.begin();
                const {i,position:[px,py]}=drag.obj;
                const ch=this.state.channels[i];
                let height=ch?locationOf(ch)[2]:0;
                const [u,v]=this.unproject(px+dx,py+dy,height);
                if(ch && drag.lift){
                    ch.elev=clamp(Math.round(drag.start-dy*.35),-15,60);
                } else if(ch) {
                    ch.az=Math.round(Math.atan2(u,-v)/deg);
                    ch.dist=clamp(Math.round(hypot(u,v)/cos(ch.elev*deg)*100)/100,.8,5.5);
                } else this.state.mic=[u,v].map(n=>clamp(Math.round(n*100)/100,-3.5,3.5));
                this.actions.update();
            } else if(!this.top) {
                this.yaw=drag.yaw+dx*.007;
                this.pitch=clamp(drag.pitch+dy*.006,.23,1.42);
                this.draw();
            }
            drag.moved=true;
        };
        el.onlostpointercapture=e=>{fingers.delete(e.pointerId);pinch=null;drag=null;el.style.cursor='grab';};
        el.onpointerleave=()=>{this.hover=null;this.draw();};
        el.onwheel=e=>{
            e.preventDefault();
            this.magnify(this.zoom*Math.exp(-e.deltaY*.001));
        };
    }
}




