(() => {
    const intro = document.querySelector('.intro');
    const panel = intro.querySelector('.wrap');
    const video = panel.querySelector('video');
    const stages = panel.querySelectorAll('.repair-stages span');
    const count = panel.querySelector('.repair-count');
    const track = panel.querySelector('.repair-track');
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
        const time = progress * (video.duration - 1 / 24);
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
        track.style.setProperty('--progress', progress);
        seek();
        if (!settled) queueRender();
    }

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
    video.addEventListener('loadedmetadata', seek);
    function showFrame() {
        video.classList.add('ready');
        // Align captions to the decoded clip, even on a slow connection.
        const time = video.currentTime;
        const next = time < 2 ? 0 : time < 3.3 ? 1 : time < 6.3 ? 2 : 3;
        if (stage !== next) {
            stages[stage].classList.remove('current');
            stages[next].classList.add('current');
            stage = next;
            count.textContent = '0' + (stage + 1) + ' / 04';
        }
        seek();
    }
    video.addEventListener('loadeddata', showFrame);
    video.addEventListener('seeked', showFrame);
    video.addEventListener('error', configure);
    reduced.addEventListener('change', configure);
    connection?.addEventListener('change', configure);
    configure();
})();
