// Project local cabinet coordinates into the same world as the listening grid.

const circle=Array.from({length:36},(_,i)=>[Math.cos(i*Math.PI/18),Math.sin(i*Math.PI/18)]);
function face(c,pts,fill,edge,width=1){
    c.beginPath();
    for(const [x,y] of pts)c.lineTo(x,y);
    c.closePath();
    if(fill){c.fillStyle=fill;c.fill();}
    if(edge){c.lineWidth=width;c.strokeStyle=edge;c.stroke();}
}
function shade(c,a,b,...colors){
    const g=c.createLinearGradient(a[0],a[1],b[0],b[1]);
    colors.forEach((v,i)=>g.addColorStop(i/(colors.length-1),v));
    return g;
}
export function enclosure(c,p,size,yaw,day){
    const d=size/2;
    const hue=day?'#315878':'#a5cfff';
    const points=[[-d,-d],[d,-d],[d,d],[-d,d]];
    face(c,points.map(q=>p(...q)),hue+'08',hue+'38');
    points.forEach(([x,z],i)=>{
        const [u,v]=points[(i+1)%4];
        if((x+u)*Math.sin(yaw)+(z+v)*Math.cos(yaw)>0.001)return;
        const q=(t,h)=>p(x+(u-x)*t,z+(v-z)*t,h);
        face(c,[q(0,0),q(1,0),q(1,2.5),q(0,2.5)],shade(c,q(.5,0),q(.5,2.5),hue+'20',hue+'04'),hue+'32');
        const count=Math.ceil(size/.72);
        for(let j=0;j<count;j++){
            const a=(j+.07)/count,b=(j+.93)/count;
            face(c,[q(a,.24),q(b,.24),q(b,2.22),q(a,2.22)],hue+'06',hue+'14');
        }
    });
}
export function cabinet(c,p,it,scale,active,power){
    const sub=it.ch.id==='LFE',w=sub?.36:.26,h=sub?.61:.88,d=sub?.31:.215;
    const tint=it.color;
    // Aim front baffles into the room. Outer faces are culled by projected winding.
    const a=-it.ch.az*Math.PI/180;
    const q=(x,y,z)=>p(it.x+scale*(x*Math.cos(a)+z*Math.sin(a)),it.z+scale*(z*Math.cos(a)-x*Math.sin(a)),it.y+y*scale);
    const corners=[[-w,d],[w,d],[w,-d],[-w,-d]];
    const base=corners.map(([x,z])=>q(x,0,z)),top=corners.map(([x,z])=>q(x,h,z));
    const edge=active?tint:'#778191';
    const visible=([a,b,c])=>(b[0]-a[0])*(c[1]-a[1])<(b[1]-a[1])*(c[0]-a[0]);
    if(visible(top))face(c,top,shade(c,top[0],top[2],'#383e47','#68717d'),edge);
    else face(c,base,'#111419',edge);
    for(let i=0;i<4;i++){
        const j=(i+1)%4,pts=[base[i],base[j],top[j],top[i]];
        if(!visible(pts))continue;
        face(c,pts,shade(c,top[i],base[j],i===0?'#414752':'#30363e','#191c22','#101217'),edge,active?1.5:.8);
        const point=(x,y,depth=0)=>i===2?q(-x,y,-d-depth):q(x,y,d+depth);
        const rect=(x,y,r,t,color)=>face(c,[point(x-r,y-t),point(x+r,y-t),point(x+r,y+t),point(x-r,y+t)],color);
        function disc(y,r,z,...colors){
            const fill=colors.length===1?colors[0]:shade(c,point(0,y+r,z),point(0,y-r,z),...colors);
            face(c,circle.map(([u,v])=>point(u*r,y+v*r,z)),fill);
        }
        if(i===2){
            rect(0,h*.48,w*.74,h*.39,'#090c11');
            for(let k=0;k<6;k++)rect(0,h*(.64+k*.034),w*.58,.005,'#444954');
            rect(0,h*.34,w*.5,.025,'#353943');
            rect(-.065,h*.34,.018,.018,'#ff8b73');
            rect(.065,h*.34,.018,.018,'#bac1cc');
            rect(0,h*.21,.068,.016,'#686f76');
        }
        if(i!==0)continue;
        function driver(y,r){
            disc(y,r,0,'#0a0a0c','#77828d');
            disc(y,r*.96,.002,'#050609');
            disc(y,r*.89,.008,'#565d65','#1a1d23','#090b0f');
            disc(y,r*.74,.01,'#090a0c','#292c31','#454951');
            disc(y,r*.37,.012+power*.045,'#656d76','#181a1d','#06070b');
        }
        driver(sub?.33:.315,sub?.255:.203);
        if(!sub)driver(.68,.106);
        rect(0,.055,.035,.009,it.muted?'#777':tint);
    }
    return [...base,...top];
}
export function capsule(c,p,[x,z],scale){
    const q=(r,y,a)=>p(x+scale*r*Math.cos(a),z+scale*r*Math.sin(a),scale*y);
    const ring=(y,r)=>circle.map(([u,v])=>p(x+scale*r*u,z+scale*r*v,scale*y));
    function cylinder(y,h,r,metal){
        const lower=ring(y,r),upper=ring(y+h,r);
        const left=lower.reduce((a,b)=>a[0]<b[0]?a:b),right=lower.reduce((a,b)=>a[0]>b[0]?a:b);
        const steel=shade(c,left,right,'#373e48','#dee6ef','#898f9a','#454a54','#c6ced7');
        for(let i=0;i<36;i++){
            const j=(i+1)%36;
            face(c,[lower[i],lower[j],upper[j],upper[i]],metal?steel:'#171b21',metal?steel:'#171b21',.7);
        }
        face(c,upper,metal?'#bfc7d3':'#262b32','#78828d',.7);
    }
    cylinder(0,.035,.19,true);
    cylinder(.035,.025,.15,false);
    cylinder(.06,.23,.026,true);
    cylinder(.29,.3,.108,true);
    for(let i=0;i<8;i++)face(c,ring(.41+i*.024,.109),null,'#11161d',1);
    cylinder(.59,.03,.09,true);
    return [q(0,0,0),q(0,.65,0)];
}



