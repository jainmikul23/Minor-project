(() => {
    const intro = document.querySelector('.intro');
    const panel = intro.querySelector('.wrap');
    const video = panel.querySelector('video');
    const stages = panel.querySelectorAll('.repair-stages span');
    const count = panel.querySelector('.repair-count');
    const steps = [...panel.querySelectorAll('.repair-steps button')];
    const starts = steps.map(step => Number(step.dataset.time));
    const lastFrameDuration = 1 / 24;
    const leadIn = starts[1];
    const canvas = panel.querySelector('canvas');
    let palace;
    const endTime = () => leadIn + (Number.isFinite(video.duration) ? video.duration : 8) - lastFrameDuration;
    const bottomBar = document.querySelector('.bottom-bar');
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    const connection = navigator.connection;
    if (!video.canPlayType('video/mp4') || !window.ResizeObserver) return;

    let frame = 0;
    let stage = 0;
    let distance = 1;
    let progress = 0;
    let lastFrame = 0;
    let snap = true;

    // Only one seek at a time. If a swipe overtakes decoding, jump straight
    // to the latest requested frame instead of queuing intermediate seeks.
    function seek() {
        if (!Number.isFinite(video.duration) || video.seeking) return;
        const time = Math.max(0, progress * endTime() - leadIn);
        if (Math.abs(time - video.currentTime) >= 1 / 48) video.currentTime = time;
    }

    function render(now) {
        frame = 0;
        const target = Math.max(0, Math.min(1, window.scrollY / distance));
        const delta = target - progress;
        // Smooth wheel steps equally on 60 and 120 Hz displays. Settle within
        // half a pixel and jump directly to restored scroll positions.
        const dt = lastFrame ? now - lastFrame : 1000 / 60;
        const settled = snap || Math.abs(delta) * distance < .5 || Math.abs(delta) > .4;
        progress = settled ? target : progress + delta * (1 - Math.exp(-dt / 38));
        snap = false;
        lastFrame = settled ? 0 : now;
        updateTrack();
        seek();
        if (!settled) queueRender();
    }

    // The scenes have different lengths. Each segment fills over its
    // own part of the clip, including when the visitor scrolls backwards.
    function updateTrack() {
        const time = progress * endTime();
        const fade = Math.max(0, Math.min(1, (time - leadIn + .4) / .4));
        video.style.setProperty('--film', fade);
        canvas.inert = fade > 0;
        if (palace) palace(Math.min(1, time / leadIn));
        updateStage();
        steps.forEach((step, i) => {
            const end = starts[i + 1] ?? endTime();
            const fill = Math.max(0, Math.min(1, (time - starts[i]) / (end - starts[i])));
            const value = String(fill);
            if (step.style.getPropertyValue('--fill') !== value) step.style.setProperty('--fill', value);
        });
    }

    steps.forEach((step, i) => {
        step.addEventListener('click', () => {
            if (!Number.isFinite(video.duration)) return;
            // Land inside the selected scene, clear of any frame rounding.
            const time = i === 0 ? 0 : i === steps.length - 1 ? endTime() : starts[i] + .25;
            window.scrollTo({top: distance * time / endTime(), behavior: 'smooth'});
        });
    });

    function queueRender() {
        if (!frame) frame = requestAnimationFrame(render);
    }

    // Centre the scene when it fits. On shorter phones let the heading
    // scroll away so the film and its caption stay above the bottom bar.
    function measure() {
        const available = window.innerHeight - bottomBar.offsetHeight;
        const space = available - panel.offsetHeight;
        const top = Math.min(intro.offsetTop, space < 0 ? space : space / 2);
        distance = intro.offsetTop - top + (intro.clientHeight - panel.offsetHeight) * .94;
        panel.style.setProperty('--pin-top', top + 'px');
        queueRender();
    }

    const observer = new ResizeObserver(measure);
    function configure() {
        snap = true;
        const enabled = !reduced.matches && !connection?.saveData && !video.error;
        intro.classList.toggle('scrub', enabled);
        if (!enabled) {
            canvas.inert = true;
            observer.disconnect();
            window.removeEventListener('resize', measure);
            window.removeEventListener('scroll', queueRender);
            cancelAnimationFrame(frame);
            frame = 0;
            video.classList.remove('ready');
            if (video.hasAttribute('src')) {
                video.removeAttribute('src');
                video.load();
            }
            return;
        }
        if (!palace) {
            import('/landing/rajwada.js').then(module => {
                palace ??= module.initPalace(canvas, stages[0]);
                if (intro.classList.contains('scrub')) queueRender();
            }).catch(() => { /* The still illustration remains available. */ });
        }
        observer.observe(panel);
        observer.observe(intro);
        window.addEventListener('resize', measure);
        window.addEventListener('scroll', queueRender, { passive: true });
        measure();
        if (!video.hasAttribute('src')) {
            video.preload = 'auto';
            video.src = matchMedia('(max-width: 839px)').matches
                ? '/landing/repair-672.mp4' : '/landing/repair-1008.mp4';
        }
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
        video.classList.add('ready');
        updateStage();
        seek();
    }
    function updateStage() {
        // Align captions to the decoded clip, even on a slow connection.
        const time = progress * endTime() < leadIn ? 0 : leadIn + video.currentTime;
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
