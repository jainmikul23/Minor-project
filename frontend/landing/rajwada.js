// A small architectural model. All geometry is baked once into one vertex buffer.
function palaceMesh() {
    const vertices = [];
    const {sin, cos, PI} = Math;
    const stone = 0x999491, sandstone = 0xc2b6aa, plaster = 0xffefcf, trim = 0xedceaa;
    const red = 0x874443, wood = 0x5d3137, shadow = 0x371e28, dark = 0x211c23, gold = 0xdca349;
    let seed = 109;
    function random() {
        seed = seed * 16807 % 2147483647;
        return seed / 2147483647;
    }
    let ox = 0, oz = 0, c = 1, s = 0;
    function origin(x = 0, z = 0, angle = 0) {
        ox = x; oz = z; c = cos(angle); s = sin(angle);
    }
    function vertex([x,y,z], color, light) {
        vertices.push(ox + c*x + s*z, y, oz + c*z - s*x,
            (color >> 16)*light, ((color >> 8)&255)*light, (color&255)*light);
    }
    function face(a,b,d,e,color,light=1) {
        vertex(a,color,light); vertex(b,color,light); vertex(d,color,light);
        if (e) {
            vertex(a,color,light); vertex(d,color,light); vertex(e,color,light);
        }
    }
    function panel(x,y,z,w,h,color,light=1) {
        const l=x-w/2, r=x+w/2;
        face([l,y,z],[r,y,z],[r,y+h,z],[l,y+h,z],color,light*(.86+.14*c-.15*s));
    }
    function box(x,y,z,w,h,depth,color) {
        const l=x-w/2, r=x+w/2, f=z+depth/2, b=z-depth/2, t=y+h;
        panel(x,y,f,w,h,color);
        face([l,y,b],[l,t,b],[l,t,f],[l,y,f],color,1.06);
        face([r,y,b],[r,t,b],[r,t,f],[r,y,f],color,.69);
        face([l,t,b],[r,t,b],[r,t,f],[l,t,f],color,1.13);
        face([l,y,b],[r,y,b],[r,y,f],[l,y,f],color,.53);
        panel(x,y,b,w,h,color,.73);
    }
    // Turn a radius profile into polygonal towers, domes, finials and tree canopies.
    function turn(x,z,profile,color,n=8) {
        const point=(i,[y,r])=>[x+r*sin((i-.5)*2*PI/n),y,z+r*cos((i-.5)*2*PI/n)];
        for(let j=1;j<profile.length;j++){
            const a=profile[j-1], b=profile[j];
            for(let i=0;i<n;i++){
                const angle=i*2*PI/n;
                const light=.84+.15*cos(angle)-.19*sin(angle)+(a[1]>b[1]?.13:a[1]<b[1]?-.23:0);
                face(point(i,a),point(i+1,a),point(i+1,b),point(i,b),color,light);
            }
        }
    }
    function arch(x,y,z,w,h,color,lobes=3) {
        const shoulder=y+h-w*.48;
        panel(x,y,z,w,h-w*.48,color);
        const point=i=>{
            const a=PI*i/(lobes*6);
            const r=w*(.5-.038*Math.abs(sin(a*lobes)));
            return [x+r*cos(a),shoulder+r*sin(a),z];
        };
        for(let i=0;i<lobes*6;i++)face([x,shoulder,z],point(i),point(i+1),null,color);
    }
    // The gate and lower two galleries are stone. The timber floors above
    // have projecting eaves with closely spaced brackets.
    const floors = [0,1.94,3.55,5.25,6.91,8.53,10.17,11.75];
    const grey = 0x837e7a, ledge = 0xa59a91, walnut = 0x482630;
    function cornice(x,y,z,w,depth,base) {
        const color = base ? grey : wood;
        box(x,y-.28,z,w,.18,depth,base ? 0x554f52 : shadow);
        box(x,y-.14,z,w+.25,.12,depth+.36,color);
        box(x,y-.035,z,w+.29,.046,depth+.41,base ? ledge : red);
        const n = Math.round(w/.16);
        for(let j=0;j<n;j++){
            box(x+w*((j+.5)/n-.5),y-.29,z+depth/2+.06,.055,.18,.17,base ? grey : red);
        }
    }
    function shutter(x,y,z,w,h,frame,rounded=true) {
        const outline = rounded ? arch : panel;
        outline(x,y,z,w,h,frame);
        outline(x,y,z+.014,w-.09,h-.065,shadow);
        outline(x,y+.03,z+.028,w-.18,h-.16,red);
        panel(x,y+.06,z+.044,.018,h-.25,walnut);
        panel(x,y-.035,z+.05,w+.08,.06,wood);
        for(const side of [-1,1]){
            const px=x+side*(w-.18)*.25;
            panel(px,y+.1,z+.041,(w-.18)*.36,h-.4,0x753f42);
            panel(px,y+.11,z+.047,(w-.18)*.29,h-.45,0x914e4c);
        }
    }
    function niche(x,y,z,w,h,closed=false) {
        arch(x,y,z,w,h,ledge);
        arch(x,y,z+.014,w*.89,h-.055,grey);
        arch(x,y,z+.028,w*.63,h*.73,0x544a4a);
        arch(x,y,z+.04,w*.51,h*.66,closed ? red : dark);
        panel(x,y-.04,z+.05,w*.85,.052,sandstone);
    }
    function cupola(x,y,z,r) {
        turn(x,z,[[y,r],[y+.13,r],[y+.15,r*.78],[y+.24,r*.84],[y+.43,r*.63],[y+.49,.05]],plaster,12);
        turn(x,z,[[y+.48,.045],[y+.63,0]],gold);
    }
    for(let i=0;i<6;i++){
        const y=floors[i], top=floors[i+1], h=top-y;
        box(0,y,-2,13,h,4,i<3?stone:plaster);
        panel(0,top-.41,.012,13,.2,i<3?0x736c68:0xb78664);
        cornice(0,top,-1.92,13.16,4.26,i<3);
        for(const side of [-1,1]){
            if(i>0) niche(side*5.94,y+.18,.04,.76,h-.57);
            for(const x of [2.58,5.46,6.45])panel(side*x,y,.03,.075,h-.24,i<3?grey:walnut);
        }
    }
    // Timber doors set into a multi-foil arch, with iron straps and brass studs.
    box(0,0,.17,3.07,3.27,.48,grey);
    arch(0,0,.43,2.89,3.14,0x504849,9);
    arch(0,0,.45,2.77,3.08,sandstone,9);
    arch(0,0,.47,2.61,3.01,grey,9);
    arch(0,0,.49,2.47,2.94,dark,9);
    arch(0,0,.51,2.26,2.83,0x864536,9);
    for(let k=-3;k<=3;k++)panel(k*.36,0,.53,.018,2.62-k*k*.085,shadow);
    for(let j=0;j<7;j++){
        const y=.16+j*.33;
        for (let k=-3;k<3;k++){
            const x=(k+.5)*.36;
            panel(x,y+.04,.533,.321,.27,0x66312b);
            panel(x,y+.07,.535,.27,.212,0x9a5640);
        }
        panel(0,y,.54,2.23,.045,wood);
        for(let k=-5;k<=5;k++)panel(k*.2-.019,y+.008,.55,.038,.038,gold);
    }
    panel(0,0,.56,.047,2.69,dark);
    for(const side of [-1,1]){
        box(side*1.48,0,.46,.16,3.31,.16,ledge);
        box(side*1.48,0,.48,.25,.34,.24,sandstone);
        turn(side*.16,.59,[[1.01,.068],[1.12,.068],[1.16,0]],gold);
    }
    function arcade(x,y,w,n,timber) {
        const color=timber?red:ledge;
        box(x,y,.48,w,1.28,1.03,color);
        cornice(x,y+.04,.5,w,1.09,!timber);
        for(let j=0;j<n;j++){
            const px=x+(j-(n-1)/2)*w/n;
            arch(px,y+.25,1.01,w/n*.85,.88,timber?walnut:grey);
            arch(px,y+.27,1.026,w/n*.73,.79,timber?0x45606d:dark);
            if(timber){
                panel(px,y+.25,1.04,.036,.79,red);
                panel(px,y+.78,1.05,w/n*.75,.044,red);
                panel(px,y+.32,1.04,w/n*.75,.04,wood);
            }
            box(px,y-.32,.81,.078,.34,.28,timber?wood:grey);
        }
        box(x,y+1.2,.48,w+.15,.11,1.25,timber?wood:grey);
        box(x,y+1.31,.48,w+.19,.08,1.33,timber?red:sandstone);
    }
    arcade(0,3.62,3.05,7,false);
    arcade(0,5.49,2.34,3,true);
    for(const side of [-1,1]){
        arcade(side*2.02,1.85,.84,3,false);
        arcade(side*2.02,5.49,.95,2,true);
        const turret=side*2.09;
        turn(turret,.48,[[3.37,.15],[3.62,.51],[4.82,.51],[4.98,.56],[5.15,.06]],ledge);
        for(let j=-1;j<=1;j++){
            origin(turret,.48,j*PI/4);
            arch(0,3.74,.48,.28,.94,dark);
        }
        origin();
        // Faceted side towers have blank stone plinths, arched niches and
        // progressively lighter framed shutters on the three upper floors.
        const x=side*3.92, z=.38, r=1.57;
        for(let i=0;i<6;i++){
            const y=floors[i], top=floors[i+1], h=top-y;
            turn(x,z,[[y,r],[top,r]],i<3?stone:i===3?wood:plaster);
            turn(x,z,[[top-.39,r+.002],[top-.275,r+.002]],i<3?grey:wood);
            turn(x,z,[[top-.29,r+.01],[top-.13,r+.09],[top-.09,r+.24]],i<3?grey:shadow);
            turn(x,z,[[top-.09,r+.24],[top,r+.24],[top+.04,r]],i<3?ledge:wood);
            for(let j=-2;j<=2;j++){
                origin(x,z,j*PI/4);
                const front=r*cos(PI/8)+.014;
                if(i===1 || i===2)niche(0,y+.19,front,.89,h-.5,i===1);
                if(i>=3){
                    shutter(0,y+.12,front,.87,h-.47,i===3?trim:wood,i>3);
                    panel(.562,y,front,.064,h-.2,trim);
                    for(let k=-3;k<=3;k++)panel(k*.17,top-.24,front+.11,.047,.14,red);
                }
            }
            origin();
        }
        turn(x,z,[[10.18,1.58],[10.3,1.56],[10.34,1.14],[10.38,0]],trim);
        cupola(x,10.36,z+1.05,.37);
        cupola(side*2.03,10.18,-.1,.3);
        // Small end pavilions and low outer wings.
        box(side*5.85,10.17,-1.46,1.42,1.31,2.65,plaster);
        niche(side*5.85,10.33,-.11,.79,.89);
        cornice(side*5.85,11.5,-1.46,1.53,2.91,false);
        cupola(side*5.85,11.52,-.25,.36);
        box(side*10.4,0,-2.3,7.8,2.13,3,stone);
        box(side*10.4,2.13,-2.3,7.8,3.34,3,plaster);
        box(side*10.4,5.45,-2.3,7.84,.13,3.27,trim);
        for(let j=0;j<4;j++){
            const wx=side*(7.5+j*1.85);
            niche(wx,2.89,-.78,.94,1.42);
            arch(wx,4.7,-.78,.88,.64,trim);
            arch(wx,4.71,-.76,.75,.55,plaster);
        }
    }
    // The central window projects on the fifth floor, with a closed
    // wooden balcony above it and three openings in the rooftop pavilion.
    for(const k of [-2,-1,0,1,2]){
        const z=k===0?.62:Math.abs(k)===1?.31:.04;
        box(k,6.92,z/2,1,1.41,z,plaster);
        shutter(k,7.06,z+.02,.8,1.07,trim);
        cornice(k,6.98,z/2,1,z+.07,false);
        panel(k-.466,6.94,z+.02,.05,1.36,wood);
    }
    for(const side of [-1,1])shutter(side*1.91,8.65,.04,.92,1.12,trim);
    box(0,8.53,.26,2.56,1.53,.57,wood);
    box(0,8.53,.65,1.24,1.54,.45,red);
    shutter(0,8.65,.89,.88,1.1,wood);
    cornice(0,8.62,.49,2.57,1.04,false);
    box(0,10.17,-.85,2.56,1.58,2.77,wood);
    for(let j=-1;j<=1;j++){
        shutter(j*.8,10.26,.56,.72,1.19,trim);
        cupola(j*.84,11.81,.49,j===0?.41:.33);
    }
    cornice(0,floors[7],-.85,2.72,3,false);
    box(0,11.74,-.85,3.02,.075,3.44,plaster);
    // Formal garden, painted palm trunks and brass lamps in the foreground.
    box(0,-.51,0,110,.25,110,0xd8b9a4);
    for(let i=0;i<3;i++)box(0,-.12*(i+1),1,14+i*.44,.12,3.2+i*.58,i===0?grey:ledge);
    for(let i=0;i<17;i++)box(0,-.383,3.95+i*.85,17,.01,.022,0xb19387);
    for(let i=-6;i<=6;i++)box(i*1.34,-.38,9,.018,.01,11,0xb19387);
    function palm(x,z,h){
        turn(x,z,[[-.38,.24],[.57,.165]],0xa84233);
        turn(x,z,[[.57,.165],[1.59,.155]],plaster);
        turn(x,z,[[1.59,.155],[h,.12]],0x867258);
        for(let i=0;i<16;i++){
            origin(x,z,i*2.4);
            const length=1.6+random()*1.3, rise=.45+random()*1.4;
            const color=[0x25563f,0x598139,0x397142,0x799440][i%4];
            const leaf=(t,w)=>[w,h+rise*sin(t*2.48)-t*t*1.44-Math.abs(w)*1.45,t*length];
            for(let j=0;j<12;j++){
                const t=j/12, width=.24*sin(PI*(t+.025));
                for(const sign of [-1,1]){
                    face(leaf(t,0),leaf(t+.09,0),leaf(t+.16,width*sign),leaf(t+.088,width*sign),color,1+sign*.19);
                }
            }
        }
        origin();
    }
    for(const side of [-1,1]){
        palm(side*8.3,1.4,6.35);
        palm(side*7.15,6.7,8.4);
        const x=side*5.1, z=5.2;
        turn(x,z,[[-.38,.24],[.1,.24],[.19,.14],[.32,.18],[.47,.085],[3.86,.065],[3.97,.18],[4.11,.09]],gold);
        turn(x,z,[[4.11,.065],[4.52,.33],[4.6,.37],[4.7,.11],[4.81,0]],0x2e333a);
        turn(x,z,[[4.23,.14],[4.53,.26]],plaster);
        box(side*6.8,-.33,8,4.7,.5,6.2,red);
        box(side*6.8,.16,8,4.76,.1,6.3,trim);
        for(let i=0;i<26;i++){
            const bx=side*(4.98+random()*3.5), bz=5.45+random()*5.3;
            turn(bx,bz,[[.26,.54],[.63,.5],[.91,.16],[.94,0]],i%2?0x437339:0x779737);
            turn(bx,bz,[[.8,.09],[.97,.18],[1.06,0]],i%3?0xca4135:0xed9532);
        }
    }
    return new Float32Array(vertices);
}

// Build the geometry away from the UI thread and transfer ownership once.
// This same module is the worker entry so there is no second mesh download.
if (typeof document === 'undefined') {
    const mesh = palaceMesh();
    self.postMessage(mesh, [mesh.buffer]);
    self.close();
}

export async function initPalace(canvas, caption) {
    const mesh = await new Promise((resolve, reject) => {
        const worker = new Worker(import.meta.url, {type:'module'});
        worker.onmessage = event => resolve(event.data);
        worker.onerror = reject;
    });
    const gl = canvas.getContext('webgl', {alpha:false, antialias:true, powerPreference:'low-power'});
    if (!gl) return;
    const program = gl.createProgram();
    function shader(type, source) {
        const part = gl.createShader(type);
        gl.shaderSource(part, source);
        gl.compileShader(part);
        gl.attachShader(program, part);
        gl.deleteShader(part);
    }
    shader(gl.VERTEX_SHADER, `
        attribute vec3 position, color;
        uniform vec3 camera;
        varying vec3 tint;
        void main() {
            vec3 p = position - vec3(0.,5.59,0.);
            float x = cos(camera.x)*p.x - sin(camera.x)*p.z;
            float z = sin(camera.x)*p.x + cos(camera.x)*p.z;
            float y = cos(camera.y)*p.y - sin(camera.y)*z;
            float d = camera.z - sin(camera.y)*p.y - cos(camera.y)*z;
            gl_Position = vec4(x*3.1/1.4,y*3.1,d*1.02-2.02,d);
            tint = color/255.;
        }`);
    shader(gl.FRAGMENT_SHADER, `
        precision mediump float;
        varying vec3 tint;
        void main(){
            // Fine grain breaks up the broad panels of masonry.
            float grain = fract(52.982 * fract(dot(gl_FragCoord.xy, vec2(.06711,.00584))));
            gl_FragColor = vec4(tint + (grain-.5)*.042,1.);
        }`);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return;
    gl.useProgram(program);
    const count = mesh.length / 6;
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, mesh, gl.STATIC_DRAW);
    for (const [name, offset] of [['position',0],['color',12]]) {
        const index = gl.getAttribLocation(program,name);
        gl.enableVertexAttribArray(index);
        gl.vertexAttribPointer(index,3,gl.FLOAT,false,24,offset);
    }
    const camera = gl.getUniformLocation(program,'camera');
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.clearColor(.55,.785,.94,1);
    let progress = 0, angle = 0, drag, frame, lastAngle;
    const clamp = value => Math.max(-28, Math.min(28, value));
    function paint() {
        frame = 0;
        if (gl.isContextLost()) return;
        gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
        gl.uniform3f(camera,angle*Math.PI/180,-.145,23.7-2.15*progress);
        gl.drawArrays(gl.TRIANGLES,0,count);
        const degrees = Math.round(angle);
        if (lastAngle !== degrees) canvas.setAttribute('aria-valuenow', degrees);
        if (lastAngle === undefined) canvas.classList.add('drawn');
        lastAngle = degrees;
    }
    function rotate(value) {
        angle = clamp(value);
        if (!frame) frame = requestAnimationFrame(paint);
    }
    const observer = new ResizeObserver(() => {
        const width = Math.min(1190, Math.round(canvas.clientWidth*devicePixelRatio/7)*7);
        if (!width || (width === canvas.width && lastAngle !== undefined)) return;
        canvas.width = width;
        canvas.height = canvas.width*5/7;
        gl.viewport(0,0,canvas.width,canvas.height);
        paint();
    });
    observer.observe(canvas);
    const label = caption.textContent;
    caption.textContent = 'Rajwada Palace, Indore · Drag to rotate';
    canvas.addEventListener('webglcontextlost', () => {
        observer.disconnect();
        canvas.classList.remove('drawn');
        caption.textContent = label;
    });
    canvas.addEventListener('pointerdown', event => {
        if (!event.isPrimary || event.button !== 0) return;
        canvas.setPointerCapture(event.pointerId);
        drag = {x:event.clientX, angle, width:canvas.clientWidth};
    });
    canvas.addEventListener('pointermove', event => {
        if (drag && canvas.hasPointerCapture(event.pointerId))
            rotate(drag.angle + (drag.x-event.clientX)*65/drag.width);
    });
    canvas.addEventListener('lostpointercapture', () => { drag = null; });
    canvas.addEventListener('keydown', event => {
        const targets = {ArrowLeft:angle-4,ArrowRight:angle+4,Home:-28,End:28};
        if (!Object.hasOwn(targets,event.key)) return;
        event.preventDefault();
        rotate(targets[event.key]);
    });
    return value => {
        if (progress === value || gl.isContextLost()) return;
        const delta = value-progress;
        progress = value;
        // Scroll already runs inside requestAnimationFrame. Draw the camera
        // in that same frame as the crossfade instead of lagging one tick.
        angle = clamp(angle + delta*10);
        if (frame) cancelAnimationFrame(frame);
        paint();
    };
}
