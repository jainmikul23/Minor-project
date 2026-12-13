/**
 * AI Agent Chatbot Widget
 * Natural language conversation interface for complaint reporting
 */

if (typeof window.SERVER_URL === 'undefined') {
    window.SERVER_URL = (typeof window !== 'undefined' && window.location && window.location.origin)
        ? window.location.origin
        : 'https://minor-project-t1cf.onrender.com';
}

// Store conversation history
let conversationHistory = [];
let currentLanguage = localStorage.getItem('lang') || 'en';

// Translations
const translations = {
    en: {
        greeting: "Hey! I'm your civic assistant. What can I help you with?",
        startReporting: "Let's get started! Tell me about the issue you want to report.",
        trackComplaint: "Sure! I'll help you track your complaint. Can you give me your complaint ID?",
        assignIssue: "Got it! Which issue would you like to assign?",
        viewDashboard: "Perfect! Let me open the dashboard for you.",
        generateReport: "I'll generate a comprehensive report for you.",
        placeholder: "Ask me anything... (e.g., 'There's a pothole on Main Street')",
        send: "Send",
        close: "Close",
        chat: "Chat with AI",
        loading: "Thinking...",
        error: "Sorry, I didn't understand that. Could you rephrase?"
    },
    hi: {
        greeting: "नमस्ते! मैं आपका सिविक सहायक हूँ। मैं आपकी क्या मदद कर सकता हूँ?",
        startReporting: "चलिए शुरू करते हैं! मुझे बताएं कि आप क्या समस्या रिपोर्ट करना चाहते हैं।",
        trackComplaint: "बिल्कुल! मैं आपकी शिकायत का ट्रैक करने में मदद करूँगा। क्या आप अपना complaint ID दे सकते हैं?",
        assignIssue: "समझ गया! आप कौन सी समस्या assign करना चाहते हैं?",
        viewDashboard: "बिल्कुल! मैं डैशबोर्ड खोलता हूँ।",
        generateReport: "मैं आपके लिए एक comprehensive report तैयार करूँगा।",
        placeholder: "मुझसे कुछ भी पूछें... (जैसे, 'Main Street पर एक गड्ढा है')",
        send: "भेजें",
        close: "बंद करें",
        chat: "AI से बात करें",
        loading: "सोच रहा हूँ...",
        error: "क्षमा करें, मुझे समझ नहीं आया। क्या आप फिर से कह सकते हैं?"
    }
};

/**
 * Initialize AI Chat Widget
 */
function initializeAIChat() {
    // Create chat widget HTML
    const chatHTML = `
        <div id="ai-chat-widget" class="ai-chat-widget">
            <!-- Chat Header -->
            <div class="ai-chat-header">
                <div class="ai-chat-title">
                    <div class="ai-avatar-badge">
                        <i class="fas fa-robot"></i>
                    </div>
                    <div>
                        <div style="font-weight: 700; font-size: 0.95rem; letter-spacing: 0.2px;">${translations[currentLanguage].chat}</div>
                        <div style="font-size: 0.72rem; color: #a5f3fc; display: flex; align-items: center; gap: 5px; margin-top: 2px;">
                            <span class="ai-status-pulse"></span> Intelligent Municipal Copilot
                        </div>
                    </div>
                </div>
                <button class="ai-chat-close" onclick="closeAIChat()">
                    Close
                </button>
            </div>

            <!-- Chat Messages Container -->
            <div class="ai-chat-messages" id="ai-chat-messages">
                <div class="ai-chat-message ai-message">
                    <div class="ai-chat-avatar">
                        <i class="fas fa-robot"></i>
                    </div>
                    <div class="ai-chat-text">
                        ${translations[currentLanguage].greeting}
                    </div>
                </div>
            </div>

            <!-- Chat Input -->
            <div class="ai-chat-input-container">
                <input
                    type="text"
                    id="ai-chat-input" aria-label="Chat message"
                    class="ai-chat-input"
                    placeholder="${translations[currentLanguage].placeholder}"
                    autocomplete="off"
                    onkeypress="handleChatKeypress(event)"
                />
                <button class="ai-chat-send" onclick="sendAIMessage()">
                    Send
                </button>
            </div>
        </div>

    `;
    document.body.insertAdjacentHTML('beforeend', chatHTML);
    document.querySelector('.voice-assistant').insertAdjacentHTML('beforeend',
        `<button class="ai-chat-toggle" id="ai-chat-toggle" onclick="toggleAIChat()">${translations[currentLanguage].chat}</button>`);
}

/**
 * Toggle AI Chat widget visibility
 */
function toggleAIChat() {
    const widget = document.getElementById('ai-chat-widget');
    const toggle = document.getElementById('ai-chat-toggle');

    if (widget && toggle) {
        if (widget.style.display === 'none' || !widget.style.display) {
            widget.style.display = 'flex';
            widget.querySelector('input').focus();
            toggle.classList.add('hidden');
        } else {
            widget.style.display = 'none';
            toggle.classList.remove('hidden');
        }
    }
}

/**
 * Close AI Chat
 */
function closeAIChat() {
    const toggle = document.getElementById('ai-chat-toggle');
    const widget = document.getElementById('ai-chat-widget');

    if (widget) widget.style.display = 'none';
    if (toggle) toggle.classList.remove('hidden');
}

/**
 * Handle Enter key in input
 */
function handleChatKeypress(event) {
    if (event.key === 'Enter') {
        sendAIMessage();
    }
}

/**
 * Send message to AI Agent
 */
async function sendAIMessage() {
    const input = document.getElementById('ai-chat-input');
    const message = input.value.trim();

    if (!message) return;

    // Clear input
    input.value = '';

    // Add user message to UI
    addChatMessage(message, 'user');

    // Show loading indicator
    showLoadingIndicator();

    try {
        // Send to server with previously collected fields
        const response = await fetch(`${SERVER_URL}/ai/process-message`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                message: message,
                userId: getUserId(),
                conversationHistory: conversationHistory,
                language: currentLanguage,
                previousFields: window.complaintFormData || {} // Send previously collected fields
            }),
            credentials: 'include'
        });

        const data = await response.json();
        removeLoadingIndicator();

        if (!response.ok) {
            addChatMessage(data.message || translations[currentLanguage].error, 'ai');
            return;
        }

        // Log the response for debugging
        console.log('AI Response:', data);

        // Store in history
        conversationHistory.push({
            user: message,
            assistant: data.followUpQuestion || data.message || 'Processing...'
        });

        // Handle based on intent
        if (data.intent === 'REPORT_COMPLAINT') {
            handleComplaintReporting(data);
        } else if (data.intent === 'TRACK_COMPLAINT') {
            // Show user's complaints
            const trackMsg = data.message || translations[currentLanguage].trackComplaint;
            addChatMessage(trackMsg, 'ai');
            // TODO: Fetch and display user's complaints
        } else if (data.intent === 'ASSIGN_ISSUE') {
            handlePageNavigation(data);
        } else if (data.intent === 'VIEW_DASHBOARD') {
            handlePageNavigation(data);
        } else if (data.intent === 'HISTORY_REPORT') {
            handlePageNavigation(data);
        } else if (data.intent && data.intent.startsWith('REDIRECT_')) {
            handlePageNavigation(data);
        } else if (data.intent === 'GENERAL_QUERY') {
            // Handle general queries
            const responseMsg = data.message || data.response || translations[currentLanguage].error;
            addChatMessage(responseMsg, 'ai');
        } else {
            // Unknown intent - show message if available
            const fallbackMsg = data.message || data.followUpQuestion || translations[currentLanguage].error;
            addChatMessage(fallbackMsg, 'ai');
        }
    } catch (error) {
        removeLoadingIndicator();
        console.error('Chat error:', error);
        addChatMessage(translations[currentLanguage].error, 'ai');
    }

    // Refocus input
    setTimeout(() => input.focus(), 100);
}

/**
 * Handle complaint reporting flow
 */
function handleComplaintReporting(data) {
    // If backend already auto-submitted the complaint autonomously
    if (data.autoSubmitted || data.action === 'autoSubmitted') {
        const successMsg = data.message || (currentLanguage === 'hi'
            ? `आपकी शिकायत सफलतापूर्वक दर्ज कर ली गई है! (शिकायत आईडी: #${data.complaintId})। विभाग: ${data.department || 'संबंधित विभाग'}। फील्ड वर्कर (${data.workerName || 'असाइन किया गया'}) को कार्यभार सौंपा गया है।`
            : `Complaint registered successfully! (ID: #${data.complaintId}). Department: ${data.department || 'Assigned'}. Field Specialist: ${data.workerName || 'Assigned Worker'}.`);

        addChatMessage(successMsg, 'ai');

        // Clear stored form data
        window.complaintFormData = {};

        // Trigger real-time dashboard refresh
        try {
            if (typeof loadComplaints === 'function') loadComplaints();
            if (typeof loadUserComplaints === 'function') loadUserComplaints();
            if (typeof fetchCitizenComplaints === 'function') fetchCitizenComplaints();
            if (typeof loadRecentComplaints === 'function') loadRecentComplaints();
        } catch (e) {
            console.log('Notice refreshing complaints on page:', e);
        }

        // Helpful follow-up prompt
        setTimeout(() => {
            const followUpMsg = currentLanguage === 'hi'
                ? 'क्या मैं आपकी और कोई सहायता कर सकता हूँ?'
                : 'Can I help you with anything else?';
            addChatMessage(followUpMsg, 'ai');
        }, 1200);
        return;
    }

    const { fields, missingFields, followUpQuestion, message } = data;

    // Store fields safely for later submission (preserve existing values)
    if (!window.complaintFormData) {
        window.complaintFormData = {};
    }
    if (fields && typeof fields === 'object') {
        Object.keys(fields).forEach(k => {
            const val = fields[k];
            if (val !== undefined && val !== null && String(val).trim() !== '') {
                window.complaintFormData[k] = val;
            }
        });
    }

    // Show AI response message
    if (message) {
        addChatMessage(message, 'ai');
    }

    // If there's a follow-up question, show it
    if (followUpQuestion) {
        setTimeout(() => {
            addChatMessage(followUpQuestion, 'ai');
        }, 500);
    }

    // If there are missing fields, continue conversation
    if (missingFields && missingFields.length > 0) {
        // Don't navigate - keep the conversation going
        console.log('Still missing fields:', missingFields);
        console.log('Current form data:', window.complaintFormData);
        console.log('Fields collected so far:', Object.keys(window.complaintFormData));
    } else {
        // All fields ready - AUTO SUBMIT (AI Agent does it automatically!)
        console.log('ALL FIELDS READY! Auto-submitting...');
        console.log('Final form data:', window.complaintFormData);

        const submittingMsg = currentLanguage === 'hi'
            ? 'बढ़िया! मेरे पास सभी जानकारी है। मैं आपकी शिकायत दर्ज कर रहा हूँ...'
            : 'Perfect! I have all the information. Submitting your complaint now...';

        addChatMessage(submittingMsg, 'ai');

        // Auto-submit after a short delay
        setTimeout(() => {
            console.log('Calling submitComplaintFromChat()...');
            submitComplaintFromChat();
        }, 1000);
    }
}

/**
 * Add confirmation buttons for complaint submission
 */
function addConfirmationButtons() {
    const messagesContainer = document.getElementById('ai-chat-messages');
    if (!messagesContainer) return;

    const buttonsHTML = `
        <div class="ai-chat-message ai-message">
            <div class="ai-chat-avatar">
                <i class="fas fa-robot"></i>
            </div>
            <div class="ai-confirmation-buttons">
                <button class="ai-confirm-btn ai-confirm-yes" onclick="submitComplaintFromChat()">
                    <i class="fas fa-check"></i> ${currentLanguage === 'hi' ? 'हाँ, दर्ज करें' : 'Yes, Submit'}
                </button>
                <button class="ai-confirm-btn ai-confirm-no" onclick="cancelComplaintSubmission()">
                    Close ${currentLanguage === 'hi' ? 'नहीं, रद्द करें' : 'No, Cancel'}
                </button>
            </div>
        </div>
    `;

    messagesContainer.insertAdjacentHTML('beforeend', buttonsHTML);
    messagesContainer.scrollTop = messagesContainer.scrollHeight;
}

/**
 * Submit complaint from chat
 */
async function submitComplaintFromChat() {
    console.log('submitComplaintFromChat() called!');
    console.log('Submitting data:', window.complaintFormData);

    // Remove confirmation buttons
    const buttons = document.querySelector('.ai-confirmation-buttons');
    if (buttons) {
        buttons.closest('.ai-chat-message').remove();
    }

    // Show submitting message
    const submittingMsg = currentLanguage === 'hi'
        ? 'आपकी शिकायत दर्ज की जा रही है...'
        : 'Submitting your complaint...';
    addChatMessage(submittingMsg, 'ai');

    try {
        // Submit complaint via API
        console.log('Sending POST request to:', `${SERVER_URL}/api/chat/submit-complaint`);
        const response = await fetch(`${SERVER_URL}/api/chat/submit-complaint`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'include',
            body: JSON.stringify(window.complaintFormData)
        });

        console.log('Response status:', response.status);
        const result = await response.json();
        console.log('Response data:', result);

        if (result.success) {
            const successMsg = currentLanguage === 'hi'
                ? `शिकायत सफलतापूर्वक दर्ज की गई! शिकायत आईडी: ${result.complaintId}`
                : `Complaint submitted successfully! Complaint ID: ${result.complaintId}`;
            addChatMessage(successMsg, 'ai');

            // Clear form data
            window.complaintFormData = {};

            // Ask if they want to do anything else
            setTimeout(() => {
                const followUpMsg = currentLanguage === 'hi'
                    ? 'क्या मैं आपकी और कोई मदद कर सकता हूँ?'
                    : 'Can I help you with anything else?';
                addChatMessage(followUpMsg, 'ai');
            }, 1000);
        } else {
            const errorMsg = currentLanguage === 'hi'
                ? `शिकायत दर्ज करने में विफल: ${result.message}`
                : `Failed to submit complaint: ${result.message}`;
            addChatMessage(errorMsg, 'ai');
        }
    } catch (error) {
        console.error('Submission error:', error);
        const errorMsg = currentLanguage === 'hi'
            ? 'शिकायत दर्ज करने में त्रुटि हुई। कृपया फिर से प्रयास करें।'
            : 'Error submitting complaint. Please try again.';
        addChatMessage(errorMsg, 'ai');
    }
}

/**
 * Cancel complaint submission
 */
function cancelComplaintSubmission() {
    // Remove confirmation buttons
    const buttons = document.querySelector('.ai-confirmation-buttons');
    if (buttons) {
        buttons.closest('.ai-chat-message').remove();
    }

    // Clear form data
    window.complaintFormData = {};

    const cancelMsg = currentLanguage === 'hi'
        ? 'ठीक है, मैंने रद्द कर दिया। क्या मैं आपकी और कोई मदद कर सकता हूँ?'
        : 'Okay, I\'ve cancelled that. Can I help you with anything else?';
    addChatMessage(cancelMsg, 'ai');
}

/**
 * Handle page navigation
 */
function handlePageNavigation(data) {
    const { targetPage, message } = data;
    addChatMessage(message || `Taking you to ${targetPage}...`, 'ai');

    setTimeout(() => {
        window.location.href = targetPage;
    }, 1500);
}

/**
 * Navigate to form page and auto-fill
 */
function navigateToFormAndFill(targetPage, formData) {
    // Store data in sessionStorage for the form page to access
    sessionStorage.setItem('complaintFormData', JSON.stringify(formData));

    // Navigate
    window.location.href = targetPage;
}

/**
 * Add message to chat UI
 */
function addChatMessage(text, role) {
    const messagesContainer = document.getElementById('ai-chat-messages');
    if (!messagesContainer) return;

    const messageClass = role === 'user' ? 'user-message' : 'ai-message';
    const avatarIcon = role === 'user' ? '<i class="fas fa-user"></i>' : '<i class="fas fa-robot"></i>';

    const messageHTML = `
        <div class="ai-chat-message ${messageClass}">
            ${role === 'ai' ? `<div class="ai-chat-avatar">${avatarIcon}</div>` : ''}
            <div class="ai-chat-text">${text}</div>
            ${role === 'user' ? `<div class="ai-chat-avatar">${avatarIcon}</div>` : ''}
        </div>
    `;

    messagesContainer.insertAdjacentHTML('beforeend', messageHTML);

    // Scroll to bottom
    messagesContainer.scrollTop = messagesContainer.scrollHeight;
}

/**
 * Show loading indicator
 */
function showLoadingIndicator() {
    const messagesContainer = document.getElementById('ai-chat-messages');
    if (!messagesContainer) return;

    const loadingHTML = `
        <div id="ai-loading-indicator" class="ai-chat-message ai-message">
            <div class="ai-chat-avatar">
                <i class="fas fa-robot"></i>
            </div>
            <div class="ai-loading">
                <span></span>
                <span></span>
                <span></span>
            </div>
        </div>
    `;

    messagesContainer.insertAdjacentHTML('beforeend', loadingHTML);
    messagesContainer.scrollTop = messagesContainer.scrollHeight;
}

/**
 * Remove loading indicator
 */
function removeLoadingIndicator() {
    const indicator = document.getElementById('ai-loading-indicator');
    if (indicator) indicator.remove();
}

/**
 * Get current user ID (from session/cookies)
 */
function getUserId() {
    // Extract from JWT or user data
    return document.cookie.split('; ').find(row => row.startsWith('userId='))?.split('=')[1] || 'anonymous';
}

/**
 * Initialize on page load
 */
document.addEventListener('DOMContentLoaded', () => {
    // Initialize AI Chat widget
    initializeAIChat();

    // Auto-fill form if data exists in sessionStorage
    const formData = sessionStorage.getItem('complaintFormData');
    if (formData) {
        try {
            const data = JSON.parse(formData);
            autoFillComplaintForm(data);
            sessionStorage.removeItem('complaintFormData');
        } catch (e) {
            console.warn('Could not parse form data:', e);
        }
    }
});

/**
 * Auto-fill complaint form with extracted data
 */
function autoFillComplaintForm(formData) {
    console.log('Auto-filling form with:', formData);

    // Map form data to HTML elements
    Object.entries(formData).forEach(([key, value]) => {
        if (!value) return;

        // Try different selectors
        const selectors = [
            `#${key}`,
            `[name="${key}"]`,
            `[data-field="${key}"]`
        ];

        let element = null;
        for (const selector of selectors) {
            element = document.querySelector(selector);
            if (element) break;
        }

        if (element) {
            if (element.tagName === 'SELECT') {
                element.value = value;
                element.dispatchEvent(new Event('change', { bubbles: true }));
            } else if (element.tagName === 'TEXTAREA' || element.type === 'text') {
                element.value = value;
                element.dispatchEvent(new Event('input', { bubbles: true }));
            }
        }
    });

    // Scroll to form
    const form = document.querySelector('form');
    if (form) {
        form.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
}
