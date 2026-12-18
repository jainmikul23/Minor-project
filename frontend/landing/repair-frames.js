// Index just the two bundled, silent AVC clips: one contiguous video track,
// 24 fps, no reordered frames, a keyframe every ten frames. For other layouts
// leave demuxing and playback entirely to the browser's native video element.
function indexClip(bytes) {
    const view = new DataView(bytes);
    const header = new TextDecoder('latin1').decode(bytes.slice(0, 4096));
    function box(name) {
        const offset = header.indexOf(name);
        if (offset < 4) throw new Error('Missing video index');
        return offset;
    }
    const avc = box('avcC');
    const description = bytes.slice(avc + 4, avc - 4 + view.getUint32(avc - 4));
    const codec = 'avc1.' + Array.from(new Uint8Array(description, 1, 3),
        n => n.toString(16).padStart(2, '0')).join('');
    const sizes = box('stsz');
    const keys = box('stss');
    const count = view.getUint32(sizes + 12);
    if (count !== 192 || header.includes('ctts') || view.getUint32(keys + 8) !== 20)
        throw new Error('Unexpected video timing');
    let offset = box('mdat') + 4;
    const chunks = Array.from({length:count}, (_, i) => {
        const key = i % 10 === 0;
        if (key && view.getUint32(keys + 12 + (i / 10) * 4) !== i + 1)
            throw new Error('Unexpected keyframe interval');
        const size = view.getUint32(sizes + 16 + i * 4);
        const data = new Uint8Array(bytes, offset, size);
        offset += size;
        return new EncodedVideoChunk({
            type: key ? 'key' : 'delta', timestamp: Math.round(i * 1e6 / 24), data
        });
    });
    if (offset !== bytes.byteLength) throw new Error('Extra media tracks');
    return {config:{codec, description, optimizeForLatency:true, hardwareAcceleration:'prefer-software'}, chunks};
}

export async function createPlayer(blob, surface, ready, fallback) {
    const {config, chunks} = indexClip(await blob.arrayBuffer());
    if (!(await VideoDecoder.isConfigSupported(config)).supported) return;
    const context = surface.getContext('2d', {alpha:false});
    if (!context) return;
    const frames = new Map();
    let target = 0, shown = -1, direction = 1;
    let busy = false, closed = false, tick, expiry, watchdog;
    const decoder = new VideoDecoder({
        output(frame) {
            const id = Math.round(frame.timestamp * 24 / 1e6);
            if (closed) return frame.close();
            frames.set(id, frame);
            if (id === target && !tick) tick = requestAnimationFrame(present);
        },
        error: fail
    });
    decoder.configure(config);

    function clear() {
        for (const frame of frames.values()) frame.close();
        frames.clear();
    }
    function close() {
        closed = true;
        clearTimeout(expiry);
        clearTimeout(watchdog);
        cancelAnimationFrame(tick);
        if (decoder.state !== 'closed') decoder.close();
        clear();
    }
    function fail() {
        if (closed) return;
        close();
        fallback();
    }
    function present() {
        tick = 0;
        const frame = frames.get(target);
        if (!frame || shown === target) return;
        if (shown < 0) {
            surface.width = frame.displayWidth;
            surface.height = frame.displayHeight;
        }
        try { context.drawImage(frame, 0, 0); } catch { return fail(); }
        shown = target;
        ready(shown);
    }
    // Keep only the current group and one neighbour in the direction
    // of travel. Decoding one group at a time bounds work during a fling.
    async function fill() {
        if (closed || busy) return;
        const group = target - target % 10;
        const ahead = group + direction * 10;
        for (const [id, frame] of frames) {
            const start = id - id % 10;
            if (start === group || start === ahead) continue;
            frame.close();
            frames.delete(id);
        }
        const start = frames.has(group) ? ahead : group;
        if (start < 0 || start >= chunks.length || frames.has(start)) return;
        busy = true;
        watchdog = setTimeout(fail, 1500);
        try {
            for (let i = start; i < Math.min(start + 10, chunks.length); i++) decoder.decode(chunks[i]);
            await decoder.flush();
            clearTimeout(watchdog);
            if (closed) return;
            if (!frames.has(start)) return fail();
            busy = false;
            fill();
        } catch { fail(); }
    }
    function seek(id) {
        if (closed || (target === id && shown >= 0)) return;
        if (target !== id) direction = Math.sign(id - target);
        target = id;
        if (tick) cancelAnimationFrame(tick);
        present();
        fill();
        clearTimeout(expiry);
        expiry = setTimeout(clear, 4000);
    }
    return {seek, close};
}
