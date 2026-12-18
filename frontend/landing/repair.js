(() => {
    const intro = document.querySelector('.intro');
    const panel = intro.querySelector('.wrap');
    const video = panel.querySelector('video');
    const stages = panel.querySelectorAll('.repair-stages span');
    const count = panel.querySelector('.repair-count');
    const steps = [...panel.querySelectorAll('.repair-steps button')];
    const starts = steps.map(step => Number(step.dataset.time));
    // Both local cuts have 192 frames at a constant 24 fps.
    const fps = 24;
    const lastFrame = 191;
    const leadIn = starts[1];
    const canvas = panel.querySelector('canvas');
    const film = panel.querySelector('.film');
    let palace, palaceLoad, player;
    const duration = leadIn + lastFrame / fps;
    const clamp = t => Math.max(0, Math.min(1, t));
    const smooth = t => t * t * (3 - 2 * t);
    const bottomBar = document.querySelector('.bottom-bar');
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    const connection = navigator.connection;
    if (!video.canPlayType('video/mp4') || !window.ResizeObserver) return;

    let frame = 0;
    let stage = 0;
    let distance = 1;
    let progress = 0;
    let lastTick = 0, velocity = 0;
    let requested = 0;
    let decoded = 0;
    let previousFade = -1;
    let loading;
    let objectURL;
    let enabled = false;
    let snap = true;

    // Only one seek at a time. If a swipe overtakes decoding, jump straight
    // to the latest requested frame instead of queuing intermediate seeks.
    function seek() {
        if (!enabled) return;
        const target = Math.max(0, Math.round((progress * duration - leadIn) * fps));
        if (player) return player.seek(target);
        if (target === requested || video.readyState < 1 || video.seeking) return;
        requested = target;
        // Seek inside the sample. An exact boundary can round to the
        // previous frame on browsers with a different media timebase.
        video.currentTime = (target + .25) / fps;
    }

    function render(now) {
        frame = 0;
        const target = clamp(window.scrollY / distance);
        const delta = target - progress;
        // Smooth wheel steps equally on 60 and 120 Hz displays. Settle within
        // half a pixel and jump directly to restored scroll positions.
        const dt = lastTick ? Math.min(50, now - lastTick) : 1000 / 60;
        // Critically damped response to stepped wheels and touch flings.
        const settled = snap || (Math.abs(delta) + Math.abs(velocity) * 32) * distance < .5;
        const decay = Math.exp(-dt / 32);
        const offset = (velocity - delta / 32) * dt;
        progress = settled ? target : clamp(target + (offset - delta) * decay);
        velocity = settled ? 0 : (velocity - offset / 32) * decay;
        snap = false;
        lastTick = settled ? 0 : now;
        updateTrack();
        seek();
        if (!settled) queueRender();
    }

    // The scenes have different lengths. Each segment fills over its
    // own part of the clip, including when the visitor scrolls backwards.
    function updateTrack() {
        const time = progress * duration;
        const fade = smooth(clamp((time - leadIn + .55) / .55));
        if (fade !== previousFade) {
            video.parentNode.style.setProperty('--film', fade);
            if (canvas.inert !== (fade > 0)) canvas.inert = fade > 0;
            previousFade = fade;
        }
        if (palace) palace(smooth(clamp(time / leadIn)));
        updateStage();
        steps.forEach((step, i) => {
            const end = starts[i + 1] ?? duration;
            const fill = clamp((time - starts[i]) / (end - starts[i]));
            const value = String(fill);
            if (step.style.getPropertyValue('--fill') !== value) step.style.setProperty('--fill', value);
        });
    }

    steps.forEach((step, i) => {
        step.addEventListener('click', () => {
            if (!enabled) return;
            // Land inside the selected scene, clear of any frame rounding.
            const time = i === 0 ? 0 : i === steps.length - 1 ? duration : starts[i] + .25;
            window.scrollTo({top: distance * time / duration, behavior: 'smooth'});
        });
    });

    function queueRender() {
        if (!frame) frame = requestAnimationFrame(render);
    }

    // Centre the scene when it fits. On shorter phones let the heading
    // scroll away so the film and its caption stay above the bottom bar.
    function measure() {
        const start = intro.offsetTop;
        const height = panel.offsetHeight;
        panel.style.setProperty('--start', start + 'px');
        panel.style.setProperty('--occupied', height + bottomBar.offsetHeight + 'px');
        const top = parseFloat(getComputedStyle(panel).top) || 0;
        distance = Math.max(1, start - top + (intro.clientHeight - height) * .94);
        queueRender();
    }

    // On a fast connection keep the small compressed clip in one local
    // blob. Reverse scrubbing then needs no HTTP range round trips.
    // Use native progressive loading on slower networks.
    async function loadFilm() {
        const url = matchMedia('(max-width: 839px)').matches
            ? '/landing/repair-672.mp4' : '/landing/repair-1008.mp4';
        video.preload = 'auto';
        if (connection && (connection.downlink < 4 ||
            (connection.effectiveType && connection.effectiveType !== '4g'))) {
            video.src = url;
            return;
        }
        loading = new AbortController();
        const {signal} = loading;
        try {
            const response = await fetch(url, {signal});
            if (!response.ok) throw new Error('Video unavailable');
            const data = await response.blob();
            if (signal.aborted) return;
            if (window.VideoDecoder && window.EncodedVideoChunk) {
                try {
                    const {createPlayer} = await import('/landing/repair-frames.js');
                    const cached = await createPlayer(data, film, id => {
                        decoded = id;
                        if (!film.classList.contains('ready')) film.classList.add('ready');
                        updateStage();
                    }, () => {
                        player = null;
                        video.src = url;
                    });
                    if (signal.aborted) return cached?.close();
                    if (cached) {
                        player = cached;
                        seek();
                        return;
                    }
                } catch { /* Native video supports older browsers and other encodings. */ }
            }
            if (signal.aborted) return;
            objectURL = URL.createObjectURL(data);
            video.src = objectURL;
        } catch {
            if (!signal.aborted) video.src = url;
        }
    }

    const observer = new ResizeObserver(measure);
    function configure() {
        const active = !reduced.matches && !connection?.saveData && !video.error;
        if (enabled === active) return;
        enabled = active;
        snap = true;
        intro.classList.toggle('scrub', enabled);
        if (!enabled) {
            canvas.inert = true;
            observer.disconnect();
            window.removeEventListener('resize', measure);
            window.removeEventListener('scroll', queueRender);
            cancelAnimationFrame(frame);
            frame = lastTick = requested = decoded = 0;
            previousFade = -1;
            loading?.abort();
            player?.close();
            player = null;
            film.classList.remove('ready');
            if (objectURL) URL.revokeObjectURL(objectURL);
            objectURL = null;
            video.classList.remove('ready');
            if (video.hasAttribute('src')) {
                video.removeAttribute('src');
                video.load();
            }
            return;
        }
        if (!palace) {
            palaceLoad ??= import('/landing/rajwada.js')
                .then(module => module.initPalace(canvas, stages[0]))
                .then(draw => {
                    palace = draw;
                    if (enabled) queueRender();
                }).catch(() => { /* The still illustration remains available. */ });
        }
        observer.observe(panel);
        observer.observe(intro);
        window.addEventListener('resize', measure);
        window.addEventListener('scroll', queueRender, { passive: true });
        measure();
        loadFilm();
    }

    window.addEventListener('pageshow', event => {
        if (event.persisted && intro.classList.contains('scrub')) {
            snap = true;
            measure();
        }
    });
    video.addEventListener('loadedmetadata', () => {
        updateTrack();
        seek();
    });
    function showFrame() {
        if (!enabled || video.seeking) return;
        decoded = requested;
        if (!video.classList.contains('ready')) {
            video.classList.add('ready');
            film.classList.remove('ready');
        }
        updateStage();
        seek();
    }
    function updateStage() {
        // Align captions to the decoded clip, even on a slow connection.
        const ready = (player ? film : video).classList.contains('ready');
        const time = ready && progress * duration >= leadIn ? leadIn + decoded / fps : 0;
        const next = starts.filter(start => start <= time).length - 1;
        if (stage !== next) {
            steps[stage].removeAttribute('aria-current');
            steps[next].setAttribute('aria-current', 'step');
            stages[stage].setAttribute('aria-hidden', 'true');
            stages[next].removeAttribute('aria-hidden');
            stages[stage].classList.remove('current');
            stages[next].classList.add('current');
            stage = next;
            count.textContent = '0' + (stage + 1) + ' / 0' + steps.length;
        }
    }
    video.addEventListener('loadeddata', showFrame);
    video.addEventListener('seeked', showFrame);
    video.addEventListener('error', configure);
    reduced.addEventListener('change', configure);
    connection?.addEventListener('change', configure);
    configure();
})();
