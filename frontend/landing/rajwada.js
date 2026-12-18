// A small architectural model. All geometry is baked once into one vertex buffer.
function palaceMesh() {
    const vertices = [];
    const {sin, cos, PI} = Math;
    const stone = 0xc69773, sandstone = 0xe0b48a, plaster = 0xffedc6, trim = 0xffdaa0;
    const red = 0x9d4031, wood = 0x682f28, shadow = 0x482526, dark = 0x231e28, gold = 0xf5ab48;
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
    function windowBay(x,y,z,w,h,shutter=true) {
        arch(x,y,z,w,h,trim);
        arch(x,y,z+.014,w*.83,h-.06,wood);
        arch(x,y+.025,z+.025,w*.68,h-.16,dark);
        if(shutter) {
            panel(x,y+.025,z+.04,w*.57,h*.66,red);
            panel(x,y+.025,z+.055,.027,h*.66,shadow);
            for(const side of [-1,1])panel(x+side*w*.25,y+.025,z+.054,.023,h*.66,0xd17951);
        }
        panel(x,y-.045,z+.06,w*1.05,.075,wood);
        panel(x,y+.02,z+.065,w*1.09,.04,trim);
    }
    function crown(x,y,z,r) {
        turn(x,z,[[y,r],[y+.12,r],[y+.14,r*.79],[y+.23,r*.83],[y+.39,r*.62],[y+.48,.045]],plaster,12);
        turn(x,z,[[y+.48,.045],[y+.68,0]],gold);
    }
    // Seven receding storeys, including the central rooftop pavilion.
    const floors=[0,1.72,3.18,4.7,6.22,7.66,9.1,10.46];
    for (let i=0;i<7;i++) {
        const y=floors[i], h=floors[i+1]-y, w=i===6?3.25:14.5;
        const wall=i<3?stone:i===3?red:plaster;
        box(0,y,-2.2,w,h,4.4,wall);
        box(0,y+h-.31,.01,w,.28,.03,i<3?0xa3765c:0xbc7955);
        box(0,y+h-.16,-2.2,w+.45,.12,5,i<3?0x97634b:wood);
        box(0,y+h-.05,-2.2,w+.65,.085,5.2,i<3?sandstone:red);
        if(i===0)continue;
        const bays=i===6?3:13, pitch=w/bays;
        for(let j=0;j<bays;j++){
            const x=(j-(bays-1)/2)*pitch;
            if(i<3 && Math.abs(x)<2)continue;
            windowBay(x,y+.19,.045,pitch*.68,h-.44,i!==3);
            panel(x-pitch*.47,y,.04,.065,h-.15,i<3?sandstone:wood);
            for(let k=-1;k<=1;k++)box(x+k*.29,y+h-.26,.18,.068,.16,.25,wood);
        }
    }
    // Studded timber gate, scalloped stone surround and projecting galleries.
    box(0,0,.18,3.55,3.38,.52,sandstone);
    arch(0,0,.45,2.99,3.16,0x966143,9);
    arch(0,0,.47,2.82,3.07,trim,9);
    arch(0,0,.49,2.64,2.98,dark,9);
    arch(0,0,.51,2.25,2.74,wood,7);
    for(let k=-5;k<=5;k++){
        panel(k*.2,0,.53,.018,1.73,shadow);
        for(let j=0;j<6;j++)panel(k*.2+.08,.19+j*.29,.55,.035,.035,gold);
    }
    panel(0,0,.56,.047,2.63,dark);
    for(const side of [-1,1]) {
        box(side*1.57,0,.47,.19,3.32,.21,stone);
        box(side*1.57,0,.47,.3,.37,.33,sandstone);
        for(let j=0;j<3;j++) {
            const y=j*1.03;
            box(side*1.57,y,.5,.26,.09,.27,trim);
        }
    }
    function gallery(x,y,w,n,color) {
        box(x,y,.42,w,1.37,1.02,color);
        box(x,y,.48,w+.18,.13,1.17,wood);
        for(let j=0;j<n;j++){
            const px=x+(j-(n-1)/2)*w/n;
            windowBay(px,y+.27,.96,w/n*.9,.9,false);
            box(px,y-.13,.74,.11,.22,.44,wood);
        }
        box(x,y+1.24,.5,w+.24,.11,1.3,wood);
        box(x,y+1.34,.54,w+.33,.06,1.35,trim);
    }
    gallery(0,3.31,3.35,7,sandstone);
    gallery(0,4.83,2.88,5,red);
    for(const side of [-1,1]){
        gallery(side*2.45,3.24,1.05,2,sandstone);
        gallery(side*2.45,1.76,1.05,2,stone);
        crown(side*2.45,4.62,.51,.36);
        // Octagonal bays wrap real corners, with a recessed window on each face.
        const x=side*4.59, z=.31, r=1.72;
        for(let i=0;i<6;i++){
            const y=floors[i], top=floors[i+1], h=top-y;
            const color=i<3?stone:i===3?0xc77953:plaster;
            turn(x,z,[[y,r],[top,r]],color);
            turn(x,z,[[top-.29,r+.01],[top-.14,r+.08],[top-.08,r+.21]],i<3?0x9c6a52:wood);
            turn(x,z,[[top-.08,r+.21],[top,r+.21],[top+.05,r]],i<3?trim:red);
            for(let j=-2;j<=2;j++){
                origin(x,z,j*PI/4);
                const front=r*cos(PI/8)+.016;
                if(i)windowBay(0,y+.2,front,.86,h-.47);
                else for(let k=1;k<6;k++)panel(0,k*.25,front,1.3,.012,0xab7e60);
                panel(.61,y,front,.055,h-.23,i>2?wood:sandstone);
            }
            origin();
        }
        turn(x,z,[[9.11,1.73],[9.28,1.69],[9.39,1.34],[9.45,0]],sandstone);
        crown(x,9.41,z,.48);
        crown(side*6.86,9.13,-.27,.38);
        crown(side*1.2,10.51,0,.32);
        // Low wings on either side.
        box(side*10.25,0,-2,6,4.65,3,0xf6daa8);
        box(side*10.25,4.56,-2,6.25,.16,3.45,wood);
        for(let j=0;j<4;j++)windowBay(side*(8+j*1.4),1.7,-.47,.84,1.4);
    }
    crown(0,10.51,0,.52);
    box(0,11.06,0,.035,1.05,.035,wood);
    face([0,12,0],[1.17,11.93,.2],[.81,11.7,.07],[0,11.59,0],0xe66926);
    face([0,11.59,0],[.81,11.7,.07],[1.14,11.39,.2],null,0xc84c1a);
    // Paved forecourt, garden borders, ornamental lamps and faceted foliage.
    box(0,-.51,0,110,.25,110,0xdec69e);
    for(let i=0;i<3;i++)box(0,-.12*(i+1),1,16+i*.44,.12,3.2+i*.58,i===0?0xbd9270:0xd8ad85);
    for(let i=0;i<17;i++)box(0,-.383,3.95+i*.85,17,.01,.022,0xba967a);
    for(let i=-6;i<=6;i++)box(i*1.34,-.38,9,.018,.01,11,0xba967a);
    function tree(x,z,h){
        turn(x,z,[[-.38,1.44],[-.366,0]],0xaf9271,12);
        turn(x,z,[[-.36,.16],[h,.08]],wood);
        for(let j=0;j<11;j++){
            const a=random()*2*PI, rad=random()*1.25, size=.72+random()*.65;
            const y=h+random()*1.3-rad*.65;
            turn(x+sin(a)*rad,z+cos(a)*rad,[[y-size,0],[y-size*.5,size*.86],[y,size],[y+size*.63,size*.71],[y+size,0]],
                [0x265947,0x388067,0x63904a,0x96ad55][j%4],7);
        }
    }
    for(const side of [-1,1]){
        for(let i=0;i<6;i++)tree(side*(8.8+random()*4),i*1.75,4+random()*2.8);
        for(let i=0;i<2;i++){
            const x=side*(5.65-i*.54),z=4.4+3.65*i;
            turn(x,z,[[-.38,.19],[.06,.19],[.16,.075],[2.89,.045],[3,.25]],0x283b42);
            turn(x,z,[[3,.16],[3.47,.26]],0xffe2a1,6);
            turn(x,z,[[3.47,.32],[3.67,.065],[3.85,0]],0x243544);
        }
        box(side*6.25,-.35,8.3,3.8,.32,6.2,stone);
        box(side*6.25,-.05,8.3,3.9,.1,6.3,trim);
        for(let i=0;i<20;i++)turn(side*(4.7+random()*2.8),5.6+random()*5.55,[[.01,.53],[.42,.57],[.74,0]],i%2?0x557734:0x759840);
    }
    return new Float32Array(vertices);
}

export function initPalace(canvas, caption) {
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
            vec3 p = position - vec3(0.,5.45,0.);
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
        void main(){ gl_FragColor = vec4(tint,1.); }`);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return;
    gl.useProgram(program);
    const mesh = palaceMesh();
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
    gl.clearColor(.66,.846,.94,1);
    let progress = 0, angle = -10, drag, frame;
    function paint() {
        frame = 0;
        if (gl.isContextLost()) return;
        gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
        gl.uniform3f(camera,angle*Math.PI/180,.06,23.7-2.4*progress);
        gl.drawArrays(gl.TRIANGLES,0,count);
        canvas.setAttribute('aria-valuenow',Math.round(angle));
        canvas.classList.add('drawn');
    }
    function rotate(value) {
        angle = Math.max(-28, Math.min(28,value));
        if (!frame) frame = requestAnimationFrame(paint);
    }
    const observer = new ResizeObserver(() => {
        canvas.width = Math.min(1190,Math.round(canvas.clientWidth*devicePixelRatio/7)*7);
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
        drag = {x:event.clientX, angle};
    });
    canvas.addEventListener('pointermove', event => {
        if (drag && canvas.hasPointerCapture(event.pointerId))
            rotate(drag.angle + (drag.x-event.clientX)*65/canvas.clientWidth);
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
        rotate(angle + delta*19);
    };
}
