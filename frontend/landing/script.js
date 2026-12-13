let isRecording = false;
let recognition = null;
let ttsEnabled = true;

document.addEventListener('DOMContentLoaded', () => {
    initializeVoiceRecognition();
    // Chat input enter key
    const chatInput = document.getElementById('chatInput');
    if (chatInput) {
        chatInput.addEventListener('keypress', function(e) {
            if (e.key === 'Enter') {
                sendMessage();
            }
        });
    }
});

// Voice Assistant Functions
function initializeVoiceRecognition() {
    if ('webkitSpeechRecognition' in window || 'SpeechRecognition' in window) {
        const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
        recognition = new SpeechRecognition();
        recognition.continuous = true;
        recognition.interimResults = true;
        recognition.lang = 'en-US';

        recognition.onstart = function() {
            updateVoiceStatus('Listening...', 'listening');
            const voiceBtn = document.getElementById('voiceBtn');
            if (voiceBtn) {
                voiceBtn.classList.add('recording');
                const voiceBtnSpan = document.querySelector('#voiceBtn span');
                if (voiceBtnSpan) voiceBtnSpan.textContent = 'Stop Listening';
            }
        };

        recognition.onresult = function(event) {
            let transcript = '';
            let finalTranscript = '';

            for (let i = event.resultIndex; i < event.results.length; i++) {
                if (event.results[i].isFinal) {
                    finalTranscript += event.results[i][0].transcript;
                } else {
                    transcript += event.results[i][0].transcript;
                }
            }

            const transcriptContent = document.getElementById('transcriptContent');
            if (transcriptContent) {
                transcriptContent.innerHTML = `<p>${finalTranscript + transcript}</p>`;
                transcriptContent.classList.add('active');
            }

            if (finalTranscript) {
                processVoiceCommand(finalTranscript.trim());
            }
        };

        recognition.onerror = function(event) {
            updateVoiceStatus('Error occurred. Please try again.', 'error');
            stopVoiceRecording();
        };

        recognition.onend = function() {
            if (isRecording) {
                recognition.start(); // Restart if still recording
            } else {
                updateVoiceStatus('Click to activate voice assistant', 'idle');
            }
        };
    } else {
        updateVoiceStatus('Voice recognition not supported in this browser', 'error');
        const voiceBtn = document.getElementById('voiceBtn');
        if (voiceBtn) voiceBtn.disabled = true;
    }
}

function toggleVoiceRecording() {
    if (!recognition) {
        showNotification('Voice recognition not available', 'error');
        return;
    }

    if (!isRecording) {
        startVoiceRecording();
    } else {
        stopVoiceRecording();
    }
}

function startVoiceRecording() {
    isRecording = true;
    recognition.start();
    updateVoiceStatus('Starting...', 'processing');
    showNotification('Voice recording started', 'info');
}

function stopVoiceRecording() {
    isRecording = false;
    if (recognition) {
        recognition.stop();
    }
    const voiceBtn = document.getElementById('voiceBtn');
    if (voiceBtn) {
        voiceBtn.classList.remove('recording');
        const voiceBtnSpan = document.querySelector('#voiceBtn span');
        if (voiceBtnSpan) voiceBtnSpan.textContent = 'Start Listening';
    }
    updateVoiceStatus('Click to activate voice assistant', 'idle');
    const transcriptContent = document.getElementById('transcriptContent');
    if (transcriptContent) transcriptContent.classList.remove('active');
}

function updateVoiceStatus(message, status) {
    const statusIndicator = document.getElementById('statusIndicator');
    const voiceStatus = document.getElementById('voiceStatus');
    
    if (!statusIndicator || !voiceStatus) return;
    
    const icon = statusIndicator.querySelector('i');
    if (!icon) return;

    voiceStatus.textContent = message;

    // Remove all status classes
    statusIndicator.classList.remove('listening', 'processing', 'error');

    // Update icon and add appropriate class
    switch (status) {
        case 'listening':
            icon.className = 'fas fa-microphone';
            statusIndicator.classList.add('listening');
            break;
        case 'processing':
            icon.className = 'fas fa-cog fa-spin';
            statusIndicator.classList.add('processing');
            break;
        case 'error':
            icon.className = 'fas fa-exclamation-triangle';
            statusIndicator.classList.add('error');
            break;
        default:
            icon.className = 'fas fa-microphone-slash';
            break;
    }
}

function processVoiceCommand(transcript) {
    const command = transcript.toLowerCase().trim();

    updateVoiceStatus('Processing command...', 'processing');

    // Helper: speak + notify + redirect
    function goTo(spokenText, notifyText, url, delay = 1500) {
        speak(spokenText);
        showNotification(notifyText, 'success');
        setTimeout(() => { window.location.href = url; }, delay);
    }

    setTimeout(() => {
        // ── WORKER PORTAL ──
        if (command.includes('worker') || command.includes('field staff') ||
            command.includes('मजदूर') || command.includes('वर्कर') ||
            command.includes('karmchari') || command.includes('कर्मचारी')) {
            goTo('Opening Worker Portal', 'Opening Worker Portal...', '/worker/login');

        // ── OFFICIAL / OFFICER PORTAL ──
        } else if (command.includes('official') || command.includes('officer') ||
                   command.includes('municipality') || command.includes('municipal') ||
                   command.includes('nagar palika') || command.includes('नगर पालिका') ||
                   command.includes('अधिकारी') || command.includes('adhikari')) {
            goTo('Opening Official Portal', 'Opening Official Portal...', '/official/login');

        // ── ADMIN PORTAL ──
        } else if (command.includes('admin') || command.includes('administrator') ||
                   command.includes('प्रशासक') || command.includes('prashask')) {
            goTo('Opening Admin Portal', 'Opening Admin Portal...', '/admin/login');

        // ── CITIZEN PORTAL ──
        } else if (command.includes('citizen') || command.includes('nagrik') ||
                   command.includes('नागरिक') || command.includes('user portal') ||
                   command.includes('login') || command.includes('sign in')) {
            goTo('Opening Citizen Portal', 'Opening Citizen Portal...', '/user/login');

        // ── REPORT / FILE COMPLAINT ──
        } else if (command.includes('report') || command.includes('complaint') ||
                   command.includes('shikayat') || command.includes('शिकायत') ||
                   command.includes('problem') || command.includes('issue') ||
                   command.includes('pothole') || command.includes('water') ||
                   command.includes('garbage') || command.includes('light') ||
                   command.includes('पानी') || command.includes('कचरा') ||
                   command.includes('सड़क') || command.includes('बिजली')) {
            goTo('Opening complaint form', 'Navigating to Report Issue...', '/user/login');

        // ── TRACK COMPLAINT ──
        } else if (command.includes('track') || command.includes('status') ||
                   command.includes('स्थिति') || command.includes('sthiti') ||
                   command.includes('check') || command.includes('update')) {
            goTo('Opening complaint tracker', 'Navigating to Track Complaint...', '/user/login');

        // ── SERVICES ──
        } else if (command.includes('service') || command.includes('seva') ||
                   command.includes('सेवा') || command.includes('features')) {
            speak('Showing services');
            showNotification('Navigating to Services', 'info');
            setTimeout(() => { window.location.href = '/services'; }, 1500);

        // ── ABOUT ──
        } else if (command.includes('about') || command.includes('ke baare') ||
                   command.includes('बारे')) {
            speak('Showing about page');
            showNotification('Navigating to About', 'info');
            setTimeout(() => { window.location.href = '/about'; }, 1500);

        // ── CONTACT ──
        } else if (command.includes('contact') || command.includes('helpline') ||
                   command.includes('संपर्क') || command.includes('sampark')) {
            speak('Showing contact page');
            showNotification('Navigating to Contact', 'info');
            setTimeout(() => { window.location.href = '/contact'; }, 1500);

        // ── HELP ──
        } else if (command.includes('help') || command.includes('madad') ||
                   command.includes('मदद') || command.includes('start') ||
                   command.includes('commands')) {
            speak('Available commands: citizen portal, official portal, worker portal, admin portal, report complaint, track complaint, services, about, contact.');
            showNotification('Voice commands: citizen / official / worker / admin / report / track / services / about / contact', 'info');

        // ── STATS ──
        } else if (command.includes('stats') || command.includes('statistics') ||
                   command.includes('आँकड़े') || command.includes('ankde')) {
            speak('Showing platform statistics');
            const statsSection = document.querySelector('.stats-section');
            if (statsSection) statsSection.scrollIntoView({ behavior: 'smooth' });

        // ── UNRECOGNIZED ──
        } else {
            speak('Command not recognized. Say help for available commands.');
            showNotification('Command not recognized. Try: "citizen portal", "worker portal", "report complaint"', 'error');
        }

        updateVoiceStatus('Click to activate voice assistant', 'idle');
    }, 1000);
}

function toggleTTS() {
    ttsEnabled = !ttsEnabled;
    const ttsBtn = document.getElementById('ttsBtn');

    if (ttsBtn) {
        if (ttsEnabled) {
            ttsBtn.innerHTML = '<i class="fas fa-volume-up"></i>';
            ttsBtn.classList.remove('disabled');
            showNotification('Text-to-speech enabled', 'success');
        } else {
            ttsBtn.innerHTML = '<i class="fas fa-volume-mute"></i>';
            ttsBtn.classList.add('disabled');
            showNotification('Text-to-speech disabled', 'info');
        }
    }
}

function speak(text) {
    if (ttsEnabled && 'speechSynthesis' in window) {
        const utterance = new SpeechSynthesisUtterance(text);
        utterance.rate = 0.8;
        utterance.pitch = 1;
        utterance.volume = 0.8;
        speechSynthesis.speak(utterance);
    }
}

// Add click handlers for command suggestions
document.addEventListener('click', function(e) {
    if (e.target.classList.contains('command-item')) {
        const command = e.target.textContent.replace(/"/g, '');
        processVoiceCommand(command);
    }
});

async function sendMessage() {
    const input = document.getElementById('chatInput');
    if (!input) return;
    
    const message = input.value.trim();
    if (message === '') return;
    
    // Add user message
    addChatMessage(message, 'user');
    input.value = '';
    
    // Show typing indicator
    const typingId = 'typing_' + Date.now();
    const chatMessages = document.getElementById('chatMessages');
    if (chatMessages) {
        const typingDiv = document.createElement('div');
        typingDiv.id = typingId;
        typingDiv.className = 'message bot-message';
        typingDiv.innerHTML = '<i class="fas fa-robot"></i> <span><i class="fas fa-spinner fa-spin"></i> Thinking...</span>';
        chatMessages.appendChild(typingDiv);
        chatMessages.scrollTop = chatMessages.scrollHeight;
    }
    
    try {
        const apiBase = (typeof window.__ENV__ !== 'undefined' && window.__ENV__.API_BASE_URL)
            ? window.__ENV__.API_BASE_URL
            : ((window.location && window.location.hostname.indexOf('uyvr') !== -1) ? 'https://minor-project-t1cf.onrender.com' : '');
        const res = await fetch(apiBase + '/ai/process-message', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ message, language: 'en' })
        });
        const data = await res.json();
        
        const typingEl = document.getElementById(typingId);
        if (typingEl) typingEl.remove();
        
        if (res.ok && data) {
            let reply = data.message || 'I am here to help you.';
            if (data.targetPage) {
                reply += ` <br><a href="${data.targetPage}" style="display:inline-block;margin-top:8px;padding:5px 12px;background:var(--primary-blue,#2563eb);color:#fff;border-radius:6px;text-decoration:none;font-size:12.5px;font-weight:600;"><i class="fas fa-arrow-right"></i> Open ${data.targetPage.replace('/', '').toUpperCase() || 'Page'}</a>`;
                if (data.action === 'redirect') {
                    showNotification(`Redirecting to ${data.targetPage}...`, 'info');
                    setTimeout(() => { window.location.href = data.targetPage; }, 1800);
                }
            }
            addChatMessage(reply, 'bot');
        } else {
            const fallback = generateBotResponse(message);
            addChatMessage(fallback, 'bot');
        }
    } catch (err) {
        const typingEl = document.getElementById(typingId);
        if (typingEl) typingEl.remove();
        const fallback = generateBotResponse(message);
        addChatMessage(fallback, 'bot');
    }
}

function addChatMessage(message, sender) {
    const chatMessages = document.getElementById('chatMessages');
    if (!chatMessages) return;
    
    const messageDiv = document.createElement('div');
    messageDiv.className = `message ${sender}-message`;
    
    if (sender === 'bot') {
        messageDiv.innerHTML = `
            <i class="fas fa-robot"></i>
            <span>${message}</span>
        `;
    } else {
        messageDiv.innerHTML = `<span>${message}</span>`;
    }
    
    chatMessages.appendChild(messageDiv);
    chatMessages.scrollTop = chatMessages.scrollHeight;
    

}

function generateBotResponse(userMessage) {
    const responses = {
        'hello': 'Hello! Welcome to the Civic Portal. How can I assist you today?',
        'services': 'We offer document processing, and analytics dashboards. Which service interests you?',
        'citizen': 'As a citizen, you can access personal services, manage documents, and track service requests through your dashboard.',
        'municipality': 'Municipality users can manage civic services, view analytics, and administer citizen requests through the administrative dashboard.',
        'help': 'I can help you navigate the portal, explain services, or guide you through the registration process. What do you need help with?',
        'blockchain': 'Our blockchain services provide secure, transparent digital transactions and immutable record keeping for government processes.',
        'cardiology': 'The healthcare portal includes cardiology services where you can access medical records, schedule appointments, and view test results.',
        'dashboard': 'Your dashboard provides real-time access to services, statistics, and personalized information based on your user type.',
        'default': 'Thank you for your message. Our support team will help you with specific inquiries. You can also explore the services section for more information.'
    };
    
    const lowerMessage = userMessage.toLowerCase();
    
    for (const [key, response] of Object.entries(responses)) {
        if (lowerMessage.includes(key)) {
            return response;
        }
    }
    
    return responses.default;
}

function showNotification(message, type = 'info') {
    // Create notification element
    const notification = document.createElement('div');
    
    notification.className = 'notice ' + type;
    notification.setAttribute('role', 'status');
    notification.textContent = message;
    document.body.appendChild(notification);
    setTimeout(() => portalMotion.dismiss(notification), 4000);
}
