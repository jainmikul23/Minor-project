const fs = require('fs');
const path = require('path');

const rootDir = path.join(__dirname, '..');
const distDir = path.join(rootDir, 'dist');
const possibleEjsPaths = [
    path.join(rootDir, 'frontend/node_modules/ejs'),
    path.join(rootDir, 'backend/node_modules/ejs'),
    path.join(rootDir, 'node_modules/ejs')
];

let ejs = null;
for (const p of possibleEjsPaths) {
    try {
        if (fs.existsSync(p)) {
            ejs = require(p);
            break;
        }
    } catch (e) {}
}

if (!ejs) {
    try {
        ejs = require('ejs');
    } catch (e) {
        console.warn('Note: ejs module not found in node_modules, using direct HTML fallback parser.');
    }
}

const IGNORED_NAMES = new Set([
    'node_modules',
    'dist',
    '.git',
    '.DS_Store',
    'package.json',
    'package-lock.json'
]);

// Clean and recreate dist
if (fs.existsSync(distDir)) {
    fs.rmSync(distDir, { recursive: true, force: true });
}
const frontendDist = path.join(rootDir, 'frontend/dist');
if (fs.existsSync(frontendDist)) {
    fs.rmSync(frontendDist, { recursive: true, force: true });
}
fs.mkdirSync(distDir, { recursive: true });

// Copy directory helper
function copyDir(src, dest) {
    if (!fs.existsSync(src)) return;
    fs.mkdirSync(dest, { recursive: true });
    const entries = fs.readdirSync(src, { withFileTypes: true });
    for (const entry of entries) {
        if (IGNORED_NAMES.has(entry.name)) continue;
        const srcPath = path.join(src, entry.name);
        const destPath = path.join(dest, entry.name);
        if (entry.isDirectory()) {
            copyDir(srcPath, destPath);
        } else {
            if (entry.name.endsWith('.sql') || entry.name.startsWith('.env') || entry.name.endsWith('.env')) continue;
            fs.copyFileSync(srcPath, destPath);
        }
    }
}

// Render EJS helper
async function renderPage(ejsRelPath, outRelPaths) {
    const fullEjs = path.join(rootDir, 'frontend', ejsRelPath);
    if (!fs.existsSync(fullEjs)) return;
    try {
        let html;
        if (ejs && typeof ejs.renderFile === 'function') {
            html = await ejs.renderFile(fullEjs, {
                user: {},
                official: {},
                worker: {}
            }, { views: [path.join(rootDir, 'frontend')] });
        } else {
            // Safe fallback reading raw HTML
            html = fs.readFileSync(fullEjs, 'utf8');
        }

        for (const outPath of outRelPaths) {
            const fullOut = path.join(distDir, outPath);
            fs.mkdirSync(path.dirname(fullOut), { recursive: true });
            fs.writeFileSync(fullOut, html, 'utf8');
        }
    } catch (err) {
        console.warn(`Warning rendering ${ejsRelPath}, falling back to raw file:`, err.message);
        try {
            const rawHtml = fs.readFileSync(fullEjs, 'utf8');
            for (const outPath of outRelPaths) {
                const fullOut = path.join(distDir, outPath);
                fs.mkdirSync(path.dirname(fullOut), { recursive: true });
                fs.writeFileSync(fullOut, rawHtml, 'utf8');
            }
        } catch (e) {}
    }
}

async function build() {
    console.log('📦 Generating static site distribution in ./dist ...');

    // 1. Copy public static assets into dist
    copyDir(path.join(rootDir, 'public'), distDir);

    // 2. Copy frontend assets (css, js, styles)
    copyDir(path.join(rootDir, 'frontend'), distDir);

    // 3. Render EJS views to static HTML
    await renderPage('landing/front.ejs', ['index.html']);
    await renderPage('landing/services.ejs', ['services/index.html', 'services.html']);
    await renderPage('landing/about.ejs', ['about/index.html', 'about.html']);
    await renderPage('landing/privacy.ejs', ['privacy/index.html', 'privacy.html']);
    await renderPage('landing/contact.ejs', ['contact/index.html', 'contact.html']);
    await renderPage('user/user.login.ejs', ['user/login/index.html', 'user/login.html']);
    await renderPage('user/user.register.ejs', ['user/register/index.html', 'user/register.html']);
    await renderPage('official/official.login.ejs', ['official/login/index.html', 'official/login.html']);
    await renderPage('official/official.register.ejs', ['official/register/index.html', 'official/register.html']);
    await renderPage('worker/worker.login.ejs', ['worker/login/index.html', 'worker/login.html']);
    await renderPage('admin/admin.login.ejs', ['admin/login/index.html', 'admin/login.html']);

    console.log('✅ ./dist created successfully with all static pages and assets!');

    // Also mirror to frontend/dist for Render configurations where Root Directory is set to "frontend"
    const frontendDist = path.join(rootDir, 'frontend/dist');
    if (fs.existsSync(frontendDist)) {
        fs.rmSync(frontendDist, { recursive: true, force: true });
    }
    copyDir(distDir, frontendDist);
    console.log('✅ ./frontend/dist mirrored successfully!');
}

build();
