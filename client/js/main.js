// Main application controller
class CommunicationAssistant {
    constructor() {
        this.socket = null;
        this.api = null;
        this.conversationUI = null;
        this.settingsManager = null;
        this.eyeGazeControls = null;
        this.translationManager = window.translationManager;

        this.currentConversationId = null;
        this.isRecording = false;
        this.currentPerson = null;
        this.people = [];
        this.audioRecorder = null;
        this.currentUser = null;

        this.init();
    }

    async init() {
        try {
            // Check authentication first
            await this.checkAuthentication();

            // Add this at the beginning
            if (!this.translationManager) {
                this.translationManager = new TranslationManager();
                await this.translationManager.init();
            }

            // Initialize socket connection
            this.socket = io();
            
            // Make socket globally available for other modules
            window.socket = this.socket;

            // Initialize modules
            this.api = new API();
            this.conversationUI = new ConversationUI();
            this.settingsManager = new SettingsManager(this.api);
            this.eyeGazeControls = new EyeGazeControls();
            this.audioRecorder = new AudioRecorder(this.socket);
            
            // Initialize VAD settings if available
            if (this.settingsManager.settings && this.settingsManager.settings.vad) {
                this.audioRecorder.updateVadSettings(this.settingsManager.settings.vad);
            }
            
            // Setup event listeners
            this.setupSocketListeners();
            this.setupUIListeners();
            
            // Load initial data and settings FIRST
            await this.loadInitialData();
            
            // THEN start eye gaze controls with correct settings
            this.eyeGazeControls.init();
            
            // Initialize file manager
            initializeFileManager();

            // Initialize people modal
            initializePeopleModal();
            
            // Display user info
            this.displayUserInfo();

            console.log('VoxAI initialized');
        } catch (error) {
            console.error('Failed to initialize:', error);
            this.showError('notifications.failedToInitialize');
        }
    }

    async checkAuthentication() {
        try {
            const response = await fetch('/api/auth/me');
            if (response.status === 401) {
                // Not authenticated, redirect to login
                window.location.href = '/login.html';
                throw new Error('Not authenticated');
            } else if (!response.ok) {
                // Other error
                console.error('Authentication check failed:', response.status);
                window.location.href = '/login.html';
                throw new Error('Authentication check failed');
            }

            const data = await response.json();
            this.currentUser = data.user;

            // Check if user has given consent
            if (!this.currentUser.consentGiven) {
                window.location.href = '/consent.html';
                throw new Error('Consent not given');
            }

            console.log('Authenticated as:', this.currentUser.username);
        } catch (error) {
            if (error.message !== 'Not authenticated' && error.message !== 'Consent not given') {
                console.error('Authentication check failed:', error);
            }
            throw error;
        }
    }

    displayUserInfo() {
        const userMenuNameEl = document.getElementById('user-menu-name');
        const userMenuEmailEl = document.getElementById('user-menu-email');
        const userMenuBtn = document.getElementById('user-menu-btn');
        const userMenuDropdown = document.getElementById('user-menu-dropdown');
        const logoutMenuBtn = document.getElementById('logout-menu-btn');
        const withdrawConsentBtn = document.getElementById('withdraw-consent-btn');
        const viewConversationsBtn = document.getElementById('view-conversations-btn');

        if (this.currentUser) {
            // Populate user info in dropdown
            if (userMenuNameEl) userMenuNameEl.textContent = this.currentUser.username;
            if (userMenuEmailEl) userMenuEmailEl.textContent = this.currentUser.email;

            // Toggle dropdown on click
            if (userMenuBtn && userMenuDropdown) {
                userMenuBtn.addEventListener('click', (e) => {
                    e.stopPropagation();
                    userMenuDropdown.classList.toggle('show');
                });

                // Close dropdown when clicking outside
                document.addEventListener('click', (e) => {
                    if (!userMenuDropdown.contains(e.target) && e.target !== userMenuBtn) {
                        userMenuDropdown.classList.remove('show');
                    }
                });
            }

            // Logout button
            if (logoutMenuBtn) {
                logoutMenuBtn.addEventListener('click', () => this.handleLogout());
            }

            // Withdraw consent button
            if (withdrawConsentBtn) {
                withdrawConsentBtn.addEventListener('click', () => this.handleWithdrawConsent());
            }

            // View conversations button - Enable and add click handler
            if (viewConversationsBtn) {
                viewConversationsBtn.disabled = false;
                viewConversationsBtn.addEventListener('click', () => {
                    userMenuDropdown.classList.remove('show'); // Close user menu
                    openConversationsModal();
                });
            }
        }
    }

    async handleWithdrawConsent() {
        if (!confirm('Are you sure you want to withdraw your consent? You will be logged out and need to give consent again to use the application.')) {
            return;
        }

        try {
            const response = await fetch('/api/auth/withdraw-consent', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' }
            });

            if (response.ok) {
                alert('Consent withdrawn successfully. You will be redirected to the login page.');
                window.location.href = '/login.html';
            } else {
                throw new Error('Failed to withdraw consent');
            }
        } catch (error) {
            console.error('Withdraw consent failed:', error);
            alert('Failed to withdraw consent. Please try again.');
        }
    }

    async handleLogout() {
        if (!confirm('Are you sure you want to log out?')) {
            return;
        }

        try {
            await fetch('/api/auth/logout', { method: 'POST' });
            window.location.href = '/login.html';
        } catch (error) {
            console.error('Logout failed:', error);
            // Redirect anyway
            window.location.href = '/login.html';
        }
    }

    initializeResponseActionButtons() {
        // Cancel button handler
        const cancelBtn = document.getElementById('cancel-responses-btn');
        if (cancelBtn) {
            cancelBtn.addEventListener('click', () => {
                this.cancelResponses();
            });
        }
        
        // Resend button handler
        const resendBtn = document.getElementById('resend-responses-btn');
        if (resendBtn) {
            resendBtn.addEventListener('click', () => {
                this.resendResponses();
            });
        }
        
        // Compose button handler
        const composeBtn = document.getElementById('compose-responses-btn');
        if (composeBtn) {
            composeBtn.addEventListener('click', () => {
                this.composeResponses();
            });
        }
    }
    
    setupSocketListeners() {
        // Connection events
        this.socket.on('connect', () => {
            this.conversationUI.setConnectionStatus(true);
        });
        
        this.socket.on('disconnect', () => {
            console.log('Disconnected from server');
            this.conversationUI.setConnectionStatus(false);
        });
        
        // Person selection events
        this.socket.on('person-set', (data) => {
            this.currentPerson = data.person;
            this.updatePersonDisplay(data.person);
        });
        
        // Recording events
        this.socket.on('recording-started', () => {
            this.isRecording = true;
            this.updateRecordingUI(true);
        });
        
        this.socket.on('recording-stopped', () => {
            this.isRecording = false;
            this.updateRecordingUI(false);
        });
        
        // Speech events
        this.socket.on('speech-detected', (data) => {
            if (data.status === 'start') {
                this.conversationUI.showSpeechIndicator();
            } else if (data.status === 'end') {
                this.conversationUI.hideSpeechIndicator();
            }
        });
        
        this.socket.on('speech-segment', async (data) => {
            console.log('Speech segment received:', data);
            // Process the audio file
            this.socket.emit('process-audio', data);
        });

        this.streamingPlayer = null; // Track current streaming player
        
        this.socket.on('tts-audio-chunk', (data) => {
            // Initialize streaming player on first chunk
            if (!this.streamingPlayer) {
                
                // Create audio element for streaming
                const audioElement = new Audio();
                audioElement.volume = 1.0;
                
                // Initialize streaming player
                this.streamingPlayer = new StreamingAudioPlayer();
                
                this.streamingPlayer.initialize(audioElement, () => {
                    // Clean up
                    this.streamingPlayer = null;
                    // Auto-start recording after response audio finishes
                    this.autoStartRecordingAfterDelay();
                }).catch(error => {
                    console.error('Failed to initialize streaming player:', error);
                    // Fall back to buffered mode would happen on server side
                    this.streamingPlayer = null;
                });
            }
            
            // Append chunk to stream
            if (this.streamingPlayer) {
                this.streamingPlayer.appendChunk(data.audio);
            }
        });
        
        this.socket.on('tts-audio-end', (data) => {
            
            if (this.streamingPlayer) {
                this.streamingPlayer.endStream();
            }
        });
        
        // EXISTING: Buffered TTS audio (fallback)
        this.socket.on('tts-audio', (data) => {
            console.log('TTS audio received (buffered mode)');
            this.playAudio(data.audio, () => {
                // Auto-start recording after response audio finishes
                this.autoStartRecordingAfterDelay();
            });
        });
        
        // Transcription and processing
        this.socket.on('transcription', (data) => {
            console.log('Transcription:', data.text);
            this.conversationUI.addMessage({
                speaker: 'You',
                content: data.text,
                type: 'user',
                person: this.currentPerson?.name || 'Unknown'
            });
        });
        
        this.socket.on('responses-generated', (data) => {
            this.currentConversationId = data.conversationId;
            // Store the complete response data including userMessage for potential resend
            this.lastResponseData = {
                userMessage: data.userMessage,
                conversationId: data.conversationId,
                personName: data.personName,
                personNotes: data.personNotes,
                responses: data.responses

            };
            this.displayResponseOptions(data.responses);
        });

        // Streaming response handler
        this.socket.on('partial-response', (data) => {
            const { text, isComplete } = data;
            
            // Check if we're in auto-response mode
            const settings = window.currentSettings || {};
            const isAutoResponse = settings.interaction?.responseMode === 'auto';
            
            if (isAutoResponse) {
                // Update the response display in real-time using existing UI elements
                this.updateStreamingResponse(text, isComplete);
            } else {
                // In manual mode, show streaming for the first option
                this.updateStreamingResponseOption(0, text, isComplete);
            }
        });
        
        this.socket.on('tts-audio', (data) => {
            console.log('TTS audio received');
            this.playAudio(data.audio, () => {
                // Auto-start recording after response audio finishes
                this.autoStartRecordingAfterDelay();
            });
        });
        
        // Speak text events
        this.socket.on('speak-audio', (data) => {
            console.log('Speak audio received');
            this.playAudio(data.audio, () => {
                // Auto-start recording after speak audio finishes
                this.autoStartRecordingAfterDelay();
            });
        });
        
        this.socket.on('speak-error', (data) => {
            console.error('Speak error:', data);
            this.showError('notifications.failedToSynthesizeSpeech');
            
            // Re-enable speak button
            const speakBtn = document.getElementById('speak-text-btn');
            speakBtn.disabled = false;
        });
        
        // Error handling
        this.socket.on('error', (data) => {
            console.error('Socket error:', data);
            this.showError(data.message);
        });
    }

    setupUIListeners() {
        
        // Recording button
        const recordBtn = document.getElementById('record-btn');
        recordBtn.addEventListener('click', () => {
            this.toggleRecording();
        });
        
        // Text input
        const textInput = document.getElementById('text-input');
        const sendBtn = document.getElementById('send-text-btn');
        const speakBtn = document.getElementById('speak-text-btn');
        
        sendBtn.addEventListener('click', () => {
            this.sendTextMessage();
        });
        
        speakBtn.addEventListener('click', () => {
            this.speakTextMessage();
        });
        
        textInput.addEventListener('keypress', (e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                this.sendTextMessage();
            }
        });
        
        // Settings button
        const settingsBtn = document.getElementById('settings-btn');
        settingsBtn.addEventListener('click', () => {
            this.settingsManager.open();
        });

        // Help button
        const helpBtn = document.getElementById('help-btn');
        if (helpBtn) {
            helpBtn.addEventListener('click', () => {
                openHelpModal();
            });
        }

        // Initialize response action buttons
        this.initializeResponseActionButtons();
        
        // Add this to handle language changes
        const languageSelect = document.getElementById('default-language');
        if (languageSelect) {
            languageSelect.addEventListener('change', (e) => {
                const newLanguage = e.target.value;
                this.translationManager.setLanguage(newLanguage);
                this.updateDynamicTexts();
            });
        }
    }
    
    async loadInitialData() {
        try {
                    // Load settings first
        const settingsResponse = await this.api.getSettings();
        this.settingsManager.loadSettings(settingsResponse.settings);
        
        // Pass VAD settings to audio recorder
        if (this.audioRecorder && settingsResponse.settings.vad) {
            this.audioRecorder.updateVadSettings(settingsResponse.settings.vad);
        }
        
        // Set initial language
        if (settingsResponse.settings.system && settingsResponse.settings.system.defaultLanguage) {
            const systemLang = settingsResponse.settings.system.defaultLanguage;
            // Only set UI language if it's one of the supported UI languages
            const supportedUILanguages = ['en', 'nl', 'es'];
            if (supportedUILanguages.includes(systemLang)) {
                this.translationManager.setLanguage(systemLang);
            } else {
                // Use English for UI but keep system language for LLM/TTS
                this.translationManager.setLanguage('en');
                console.info(`System language is ${systemLang}, but UI will use English`);
            }
            // Apply translations immediately:
            this.translationManager.applyTranslations();
        }
            
            // Apply eye gaze settings to the controls - FIXED
            if (settingsResponse.settings.eyeGaze) {
                const serverDuration = settingsResponse.settings.eyeGaze.hoverDuration; // Should be 3000ms
                const durationInSeconds = serverDuration / 1000; // Convert to 3 seconds
                
                this.eyeGazeControls.updateSettings({
                    hoverDuration: durationInSeconds, // Pass 3 seconds, will become 3000ms internally
                    visualFeedback: settingsResponse.settings.eyeGaze.visualFeedback
                });
            } else {
                // Ensure default 3-second duration
                this.eyeGazeControls.updateSettings({
                    hoverDuration: 3, // 3 seconds (will be converted to 3000ms internally)
                    visualFeedback: true
                });
            }
            // Load people
            try {
                const peopleResponse = await this.api.getPeople();
                this.people = peopleResponse.people || peopleResponse || [];
                
                const savedPersonId = localStorage.getItem('selectedPersonId');
                if (savedPersonId && this.people.length > 0) {
                    const savedPerson = this.people.find(p => p.id === savedPersonId);
                    if (savedPerson) {
                        this.currentPerson = savedPerson;

                        // Remove data-i18n BEFORE translations are applied to prevent overwriting
                        const indicator = document.getElementById('current-speaker');
                        if (indicator) {
                            indicator.removeAttribute('data-i18n');
                        }

                        this.socket.emit('set-person', savedPersonId);

                        // Update display after a delay to ensure all translation events have settled
                        setTimeout(() => {
                            this.updatePersonDisplay(savedPerson);
                        }, 500);
                    } else {
                        localStorage.removeItem('selectedPersonId');
                        this.currentPerson = null;
                        this.updatePersonDisplay(null);
                    }
                } else {
                    this.currentPerson = null;
                    this.updatePersonDisplay(null);
                }
            } catch (err) {
                console.error('Failed to load people:', err);
                this.people = [];
                this.currentPerson = null;
                this.updatePersonDisplay(null);
            }
            
            // Load recent conversations
            try {
                const recentConversations = await this.api.getRecentConversations();
                // ... handle conversations if needed ...
            } catch (error) {
                console.warn('Could not load recent conversations:', error);
                // This is not critical, continue without it
            }
            
        } catch (error) {
            console.error('Failed to load initial data:', error);
        }
    }
    
    async selectPerson(personId) {
        let person = this.people.find(p => p.id === personId);

        // If person not found in local cache, reload from server
        if (!person) {
            console.log(`Person ${personId} not in cache, reloading...`);
            await this.reloadPeople();
            person = this.people.find(p => p.id === personId);
        }

        if (person) {
            console.log(`Selecting person: ${person.name} (ID: ${personId})`);
            this.currentPerson = person;

            // Save to localStorage for persistence
            localStorage.setItem('selectedPersonId', personId);

            this.socket.emit('set-person', personId);

            // Clear the conversation transcript when switching people
            console.log('Clearing conversation for person:', person.name);
            if (this.conversationUI && typeof this.conversationUI.clearConversation === 'function') {
                this.conversationUI.clearConversation();
            } else {
                console.error('conversationUI.clearConversation() is not available');
            }

            // Update UI
            this.updatePersonDisplay(person);

            // Show welcome message for this person
            showTranslatedNotification('notifications.nowTalkingTo', 'info', { name: person.name });
        } else {
            console.error(`Person not found with ID: ${personId}`);
        }
    }

    async reloadPeople() {
        try {
            const peopleResponse = await this.api.getPeople();
            this.people = peopleResponse.people || peopleResponse || [];
            console.log(`Reloaded ${this.people.length} people`);
        } catch (error) {
            console.error('Failed to reload people:', error);
        }
    }
    
    updatePersonDisplay(person) {
        const indicator = document.getElementById('current-speaker');
        if (indicator) {
            if (person && person.name) {
                // Remove data-i18n to prevent translation system from overwriting
                indicator.removeAttribute('data-i18n');

                // Use translation for "Talking to" message
                const talkingToText = this.translationManager.translate('notifications.nowTalkingTo', { name: person.name });
                indicator.textContent = talkingToText;
            } else {
                // Restore data-i18n attribute so translation system handles it
                indicator.setAttribute('data-i18n', 'app.currentSpeaker');
                indicator.textContent = this.translationManager.getTranslation('app.currentSpeaker');
            }
        }
    }
    
    toggleRecording() {
        if (!this.currentPerson) {
            this.showError('notifications.pleaseSelectPerson');
            return;
        }
        
        if (this.isRecording) {
            this.socket.emit('stop-recording');
        } else {
            this.socket.emit('start-recording');
        }
    }
    
    updateRecordingUI(isRecording) {
        const recordBtn = document.getElementById('record-btn');
        const recordingIndicator = document.getElementById('recording-indicator');
        
        if (isRecording) {
            recordBtn.classList.add('recording');
            recordBtn.querySelector('span').textContent = 'Stop Recording';
            recordingIndicator.classList.add('active');
        } else {
            recordBtn.classList.remove('recording');
            recordBtn.querySelector('span').textContent = 'Start Recording';
            recordingIndicator.classList.remove('active');
        }
    }

    autoStartRecordingAfterDelay() {
        // Start recording automatically after AI speaks, with a short delay
        setTimeout(() => {
            if (!this.isRecording && this.currentPerson) {
                console.log('Auto-starting recording after AI speech');
                this.socket.emit('start-recording');
            }
        }, 800); // 800ms delay to avoid capturing audio tail
    }
    
    sendTextMessage() {
        if (!this.currentPerson) {
            this.showError('notifications.pleaseSelectPerson');
            return;
        }
        
        const textInput = document.getElementById('text-input');
        const text = textInput.value.trim();
        
        if (!text) return;
        
        // Add message to UI as user message
        this.conversationUI.addMessage({
            speaker: 'You',
            content: text,
            type: 'user',
            person: this.currentPerson.name
        });
        
        // Send to server
        this.socket.emit('text-input', {
            text: text
        });
        
        // Clear input
        textInput.value = '';
        textInput.focus();
    }

    speakTextMessage() {
        if (!this.currentPerson) {
            this.showError('notifications.pleaseSelectPerson');
            return;
        }
        
        const textInput = document.getElementById('text-input');
        const speakBtn = document.getElementById('speak-text-btn');
        const text = textInput.value.trim();
        
        if (!text) return;
        
        // Disable button during processing
        speakBtn.disabled = true;
        
        // Add message to UI as assistant message - CONSISTENT WITH selectResponse
        this.conversationUI.addMessage({
            speaker: 'You (via AI)',
            content: text,
            type: 'assistant',
            person: this.currentPerson?.name || 'Unknown'
        });
        
        // Send to server for TTS
        this.socket.emit('speak-text', {
            text: text,
            personId: this.currentPerson.id
        });
        
        // Clear input
        textInput.value = '';
        textInput.focus();
        
        // Re-enable button after a short delay
        setTimeout(() => {
            speakBtn.disabled = false;
        }, 500);
    }

    updateStreamingResponse(text, isComplete) {
        // Use existing response container
        const responseContainer = document.querySelector('.assistant-message') || 
                                  document.querySelector('.response-text') ||
                                  document.querySelector('.message-content');
        
        if (responseContainer) {
            // Update content with current text
            responseContainer.textContent = text;
            
            // Add visual indicator for streaming (optional, using existing classes)
            if (!isComplete) {
                responseContainer.classList.add('streaming');
            } else {
                responseContainer.classList.remove('streaming');
            }
        }
    }

    updateStreamingResponseOption(index, text, isComplete) {
        // For manual mode - update specific response option using existing UI
        const responseOptions = document.querySelectorAll('.response-option');
        
        if (responseOptions[index]) {
            const option = responseOptions[index];
            const textElement = option.querySelector('.response-text') || option;
            
            textElement.textContent = text;
            
            // Use existing hover/active classes for visual feedback
            if (!isComplete) {
                option.classList.add('streaming');
            } else {
                option.classList.remove('streaming');
            }
        }
    }
    
    displayResponseOptions(responses) {
        const responseSelection = document.getElementById('response-selection');
        const responseOptions = document.getElementById('response-options');
        
        // Clear existing options
        responseOptions.innerHTML = '';
        
        // Create response buttons
        responses.forEach((response, index) => {
            const option = document.createElement('div');
            option.className = 'response-option';
            option.textContent = response;
            option.dataset.responseIndex = index;
            
            // Add click handler
            option.addEventListener('click', () => {
                this.selectResponse(response);
            });
            
            // CRITICAL: Add to eye gaze targets for hover selection with visual feedback
            this.eyeGazeControls.addTarget(option, () => {
                this.selectResponse(response);
            });
            
            responseOptions.appendChild(option);
        });
        
        // Show response selection
        responseSelection.classList.add('active');
    }
    
    selectResponse(responseText) {
        // Add response to conversation as assistant
        this.conversationUI.addMessage({
            speaker: 'You (via AI)',
            content: responseText,
            type: 'assistant',
            person: this.currentPerson?.name || 'Unknown'
        });

        // Clear the response selection UI
        this.cancelResponses();

        // Clear eye gaze targets
        this.eyeGazeControls.clearTargets();

        // Hide response selection
        const responseSelection = document.getElementById('response-selection');
        if (responseSelection) {
            responseSelection.classList.remove('active');
        }

        // Check if streaming is supported and enabled
        const useStreaming = window.StreamingAudioPlayer &&
            window.StreamingAudioPlayer.isSupported() &&
            (window.currentSettings?.tts?.streaming !== false); // Default to true

        // Send selected response to server with streaming preference
        this.socket.emit('select-response', {
            responseText: responseText,
            conversationId: this.currentConversationId,
            useStreaming: useStreaming
        });

        if (useStreaming) {
        } else {
            console.log('Using buffered TTS mode');
        }
        
        // Clear last response data since a response was selected
        this.lastResponseData = null;
    }
    
    cancelResponses() {
        
        // Hide response selection UI
        const responseSelection = document.getElementById('response-selection');
        responseSelection.classList.remove('active');
        
        // Clear eye gaze targets
        this.eyeGazeControls.clearTargets();
        
        // Clear current conversation ID and last response data
        this.currentConversationId = null;
        this.lastResponseData = null;
        
        // Start recording immediately
        this.socket.emit('start-recording');
    }
    
    composeResponses() {
        console.log('Composing response (returning to main screen)');
        
        // Stop recording when user chooses to compose manually
        this.socket.emit('stop-recording');
        // Hide response selection UI
        const responseSelection = document.getElementById('response-selection');
        responseSelection.classList.remove('active');
        
        // Clear eye gaze targets
        this.eyeGazeControls.clearTargets();
        
        // Clear current conversation ID and last response data
        this.currentConversationId = null;
        this.lastResponseData = null;
        
        // Focus cursor on the text input box
        const textInput = document.getElementById('text-input');
        if (textInput) {
            textInput.focus();
        }
        
        // Note: Unlike cancelResponses(), we do NOT start recording automatically
        // This allows the user to compose their own message or take other actions
    }
    
    resendResponses() {
        console.log('Requesting new responses');
        
        // Disable the resend button temporarily to prevent spam
        const resendBtn = document.getElementById('resend-responses-btn');
        if (resendBtn) {
            resendBtn.disabled = true;
        }
        
        // Get the last conversation data from responses-generated event
        if (this.lastResponseData && this.lastResponseData.userMessage) {
            const userMessage = this.lastResponseData.userMessage;
            
            // Clear current response options
            const responseOptions = document.getElementById('response-options');
            responseOptions.innerHTML = '<div class="loading-message">Generating new responses...</div>';
            
            // Clear eye gaze targets
            this.eyeGazeControls.clearTargets();
            
            // Emit socket event to regenerate responses
            this.socket.emit('regenerate-responses', {
                text: userMessage,
                conversationId: this.currentConversationId
            });
        } else {
            // If no context available, just hide the response selection
            this.cancelResponses();
            this.showError('notifications.unableToRegenerateResponses');
        }
        
        // Re-enable button after 2 seconds
        setTimeout(() => {
            if (resendBtn) {
                resendBtn.disabled = false;
            }
        }, 2000);
    }
    
    playAudio(base64Audio, onComplete = null) {
        let audioUrl = null;
        let audio = null;
        let completed = false;

        const cleanup = () => {
            if (audioUrl) {
                URL.revokeObjectURL(audioUrl);
                audioUrl = null;
            }
            if (audio) {
                audio.onended = null;
                audio.onerror = null;
            }
        };

        const finish = () => {
            if (!completed) {
                completed = true;
                cleanup();
                if (onComplete && typeof onComplete === 'function') {
                    onComplete();
                }
            }
        };

        try {
            // Convert base64 to ArrayBuffer
            const binaryString = atob(base64Audio);
            const len = binaryString.length;
            const bytes = new Uint8Array(len);
            for (let i = 0; i < len; i++) {
                bytes[i] = binaryString.charCodeAt(i);
            }
            const blob = new Blob([bytes], { type: 'audio/mpeg' });
            audioUrl = URL.createObjectURL(blob);

            audio = new Audio(audioUrl);

            audio.onended = () => {
                console.log('Audio playback completed');
                finish();
            };

            audio.onerror = (error) => {
                console.error('Audio playback failed:', error);
                this.showError('notifications.failedToPlayAudio');
                finish();
            };

            audio.play().catch(error => {
                console.error('Failed to start audio playback:', error);
                this.showError('notifications.failedToPlayAudio');
                finish();
            });
        } catch (error) {
            console.error('Failed to process audio:', error);
            this.showError('notifications.failedToProcessAudio');
            finish();
        }
    }
    
    
    
    showError(message) {
        showTranslatedNotification(message, 'error');
    }
    
    updateDynamicTexts() {
        // Update recording button text
        const recordBtn = document.getElementById('record-btn');
        if (recordBtn) {
            const isRecording = this.audioRecorder && this.audioRecorder.isRecording;
            const btnText = recordBtn.querySelector('span');
            if (btnText) {
                btnText.textContent = this.translationManager.getTranslation(
                    isRecording ? 'buttons.stopRecording' : 'buttons.startRecording'
                );
            }
        }
    }
}

// Help Modal Functions
function openHelpModal() {
    const modal = document.getElementById('help-modal');
    modal.style.display = 'block';
    
    // Generate help content in current language
    generateHelpContent(window.translationManager);
    
    // Add event listeners for navigation buttons
    const navButtons = modal.querySelectorAll('.help-nav-btn');
    navButtons.forEach(btn => {
        btn.addEventListener('click', () => {
            showHelpSection(btn.dataset.section);
        });
    });
    
    // Add event listener for close button
    const closeBtn = modal.querySelector('#close-help');
    if (closeBtn) {
        closeBtn.addEventListener('click', closeHelpModal);
    }
    
    // Add eye gaze targets if available
    if (window.app && window.app.eyeGazeControls && window.app.eyeGazeControls.isEnabled) {
        setTimeout(() => {
            const buttons = modal.querySelectorAll('.help-nav-btn, .close-btn');
            buttons.forEach(btn => {
                window.app.eyeGazeControls.addTarget(btn);
            });
        }, 100);
    }
}

function closeHelpModal() {
    const modal = document.getElementById('help-modal');
    modal.style.display = 'none';
    
    // Remove eye gaze targets
    if (window.app && window.app.eyeGazeControls && window.app.eyeGazeControls.isEnabled) {
        const buttons = modal.querySelectorAll('.help-nav-btn, .close-btn');
        buttons.forEach(btn => {
            window.app.eyeGazeControls.removeTarget(btn);
        });
    }
}

function showHelpSection(sectionName) {
    // Update navigation buttons
    document.querySelectorAll('.help-nav-btn').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.section === sectionName);
    });
    
    // Update content sections
    document.querySelectorAll('.help-section').forEach(section => {
        section.classList.toggle('active', section.id === `${sectionName}-section`);
    });
}

// Modified generateHelpContent function to preserve custom graphics
function generateHelpContent(translationManager) {
    // Instead of replacing content, just apply translations to existing content
    // This preserves all the custom graphics and styling you've added
    
    // Apply translations to all elements with data-i18n attributes
    const elementsWithTranslations = document.querySelectorAll('[data-i18n]');
    elementsWithTranslations.forEach(element => {
        const translationKey = element.getAttribute('data-i18n');
        const translation = translationManager.getTranslation(translationKey);
        if (translation && translation !== translationKey) {
            // Preserve HTML content for elements that might contain graphics
            if (element.innerHTML.includes('<img') || element.innerHTML.includes('<button') || element.innerHTML.includes('<svg')) {
                // For elements with graphics, only translate text nodes
                const textNodes = Array.from(element.childNodes).filter(node => node.nodeType === Node.TEXT_NODE);
                textNodes.forEach(textNode => {
                    if (textNode.textContent.trim()) {
                        textNode.textContent = translation;
                    }
                });
            } else {
                // For plain text elements, replace the entire content
                element.textContent = translation;
            }
        }
    });
    
    // Show overview by default
    showHelpSection('overview');
}

// Removed createHelpSection function - no longer needed since we preserve existing HTML content

// Global helper function for translated notifications
window.showTranslatedNotification = function(translationKey, type = 'info', params = {}) {
    if (!window.translationManager) {
        console.warn('Translation manager not ready, showing key:', translationKey);
        return;
    }
    
    let message = window.translationManager.getTranslation(translationKey);
    
    // Replace parameters in the message
    if (params && typeof params === 'object') {
        Object.keys(params).forEach(key => {
            const placeholder = `{${key}}`;
            message = message.replace(new RegExp(placeholder, 'g'), params[key]);
        });
    }
    
    if (window.app && window.app.conversationUI && window.app.conversationUI.showNotification) {
        window.app.conversationUI.showNotification(message, type);
    } else {
        console.log(`[${type}] ${message}`);
    }
}

// Info Modal functionality
document.addEventListener('DOMContentLoaded', () => {
    const infoBtn = document.getElementById('info-btn');
    const infoModal = document.getElementById('info-modal');
    const closeInfoBtn = document.getElementById('close-info');
    
    // Open modal
    infoBtn.addEventListener('click', () => {
        infoModal.classList.add('active');
    });
    
    // Close modal
    closeInfoBtn.addEventListener('click', () => {
        infoModal.classList.remove('active');
    });
    
    // Close modal when clicking outside
    infoModal.addEventListener('click', (e) => {
        if (e.target === infoModal) {
            infoModal.classList.remove('active');
        }
    });
    
    // Close modal with Escape key
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && infoModal.classList.contains('active')) {
            infoModal.classList.remove('active');
        }
    });
    
    // Help Modal functionality
    const helpModal = document.getElementById('help-modal');
    
    // Close help modal when clicking outside
    if (helpModal) {
        helpModal.addEventListener('click', (e) => {
            if (e.target === helpModal) {
                closeHelpModal();
            }
        });
    }
    
    // Close help modal with Escape key
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && helpModal && helpModal.style.display === 'block') {
            closeHelpModal();
        }
    });
});

// ============================================================================
// CONVERSATIONS MODAL FUNCTIONS
// ============================================================================

/**
 * Open conversations modal and load conversation list
 */
async function openConversationsModal() {
    const modal = document.getElementById('conversations-modal');
    const conversationsList = document.getElementById('conversations-list');

    if (!modal || !conversationsList) return;

    // Show modal
    modal.style.display = 'flex';
    modal.classList.add('show');

    // Load conversations
    try {
        conversationsList.innerHTML = '<p class="loading-message">Loading conversations...</p>';

        const response = await fetch('/api/conversations');
        const data = await response.json();

        if (!data.success) {
            throw new Error(data.error || 'Failed to load conversations');
        }

        const conversations = data.conversations || [];

        if (conversations.length === 0) {
            conversationsList.innerHTML = '<p class="no-conversations-message">No conversations yet. Start chatting to create your first conversation!</p>';
            return;
        }

        // Render conversations
        conversationsList.innerHTML = conversations.map(conv => {
            const createdDate = new Date(conv.created_at);
            const updatedDate = new Date(conv.updated_at);
            const dateStr = updatedDate.toLocaleDateString();
            const timeStr = updatedDate.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

            // Get preview from last exchange
            let preview = 'No messages yet';
            if (conv.last_exchange) {
                const msg = conv.last_exchange.user_message;
                preview = msg === '[SPEAK_MESSAGE]' ? '[Speak request]' : msg.substring(0, 60) + (msg.length > 60 ? '...' : '');
            }

            return `
                <div class="conversation-item" style="text-align: center; margin-left: auto; margin-right: auto;">
                    <button class="conversation-delete-btn" onclick="event.stopPropagation(); deleteConversation('${conv.id}')" title="Delete conversation">
                        <img src="assets/trash.ico" alt="Delete" class="delete-icon-red">
                    </button>
                    <div class="conversation-content-wrapper">
                        <div class="conversation-content" onclick="openConversationDetail('${conv.id}')">
                            <div class="conversation-header">
                                <div class="conversation-person">${escapeHtml(conv.person_name)}</div>
                                <div class="conversation-date">${dateStr}</div>
                            </div>
                            <div class="conversation-details">
                                <span>💬 ${conv.exchange_count} exchanges</span>
                                <span>📅 Last: ${timeStr}</span>
                            </div>
                            <div class="conversation-preview">"${escapeHtml(preview)}"</div>
                        </div>
                    </div>
                </div>
            `;
        }).join('');

    } catch (error) {
        console.error('Failed to load conversations:', error);
        conversationsList.innerHTML = '<p class="error-message">Failed to load conversations. Please try again.</p>';
    }
}

/**
 * Open conversation detail modal
 */
async function openConversationDetail(conversationId) {
    const modal = document.getElementById('conversation-detail-modal');
    const personNameEl = document.getElementById('conversation-person-name');
    const metadataEl = document.getElementById('conversation-metadata');
    const exchangesEl = document.getElementById('conversation-exchanges');

    if (!modal || !personNameEl || !metadataEl || !exchangesEl) return;

    // Show modal
    modal.style.display = 'flex';
    modal.classList.add('show');

    // Load conversation detail
    try {
        exchangesEl.innerHTML = '<p class="loading-message">Loading conversation...</p>';

        const response = await fetch(`/api/conversations/${conversationId}`);
        const data = await response.json();

        if (!data.success) {
            throw new Error(data.error || 'Failed to load conversation');
        }

        const conversation = data.conversation;

        // Update header
        personNameEl.textContent = conversation.person_name;

        // Update metadata
        const createdDate = new Date(conversation.created_at).toLocaleString();
        const updatedDate = new Date(conversation.updated_at).toLocaleString();
        metadataEl.innerHTML = `
            <p><strong>Person:</strong> ${escapeHtml(conversation.person_name)}</p>
            ${conversation.person_notes ? `<p><strong>Notes:</strong> ${escapeHtml(conversation.person_notes)}</p>` : ''}
            <p><strong>Created:</strong> ${createdDate}</p>
            <p><strong>Last Updated:</strong> ${updatedDate}</p>
            <p><strong>Total Exchanges:</strong> ${conversation.exchanges.length}</p>
        `;

        // Render exchanges
        if (conversation.exchanges.length === 0) {
            exchangesEl.innerHTML = '<p class="no-conversations-message">No exchanges in this conversation yet.</p>';
            return;
        }

        exchangesEl.innerHTML = conversation.exchanges.map(exchange => {
            const timestamp = new Date(exchange.timestamp).toLocaleString();
            const exchangeType = exchange.exchange_type || 'complete';
            const personName = conversation.person_name || 'Person';

            // Handle different exchange types
            if (exchange.user_message === '[SPEAK_MESSAGE]') {
                // Speak-only exchange (what you said to them)
                return `
                    <div class="exchange-item exchange-assistant">
                        <div class="exchange-timestamp">${timestamp} <span class="exchange-type-badge exchange-type-speak_only">SPEAK ONLY</span></div>
                        <div class="exchange-speaker">You:</div>
                        <div class="exchange-content">${escapeHtml(exchange.assistant_response || '')}</div>
                    </div>
                `;
            } else if (!exchange.assistant_response) {
                // Unanswered exchange (what they said, no response yet)
                return `
                    <div class="exchange-item exchange-user">
                        <div class="exchange-timestamp">${timestamp} <span class="exchange-type-badge exchange-type-unanswered">UNANSWERED</span></div>
                        <div class="exchange-speaker">${escapeHtml(personName)}:</div>
                        <div class="exchange-content">${escapeHtml(exchange.user_message)}</div>
                    </div>
                `;
            } else {
                // Complete exchange (they said something, you responded)
                return `
                    <div class="exchange-item exchange-user">
                        <div class="exchange-timestamp">${timestamp}</div>
                        <div class="exchange-speaker">${escapeHtml(personName)}:</div>
                        <div class="exchange-content">${escapeHtml(exchange.user_message)}</div>
                    </div>
                    <div class="exchange-item exchange-assistant">
                        <div class="exchange-speaker">You:</div>
                        <div class="exchange-content">${escapeHtml(exchange.assistant_response)}</div>
                    </div>
                `;
            }
        }).join('');

        // Scroll to bottom
        exchangesEl.scrollTop = exchangesEl.scrollHeight;

    } catch (error) {
        console.error('Failed to load conversation detail:', error);
        exchangesEl.innerHTML = '<p class="error-message">Failed to load conversation. Please try again.</p>';
    }
}

/**
 * Close conversations modal
 */
function closeConversationsModal() {
    const modal = document.getElementById('conversations-modal');
    if (modal) {
        modal.style.display = 'none';
        modal.classList.remove('show');
    }
}

/**
 * Close conversation detail modal
 */
function closeConversationDetailModal() {
    const modal = document.getElementById('conversation-detail-modal');
    if (modal) {
        modal.style.display = 'none';
        modal.classList.remove('show');
    }
}

/**
 * Escape HTML to prevent XSS
 */
function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}

/**
 * Delete a single conversation
 */
async function deleteConversation(conversationId) {
    if (!confirm('Are you sure you want to delete this conversation? This action cannot be undone.')) {
        return;
    }

    try {
        const response = await fetch(`/api/conversations/${conversationId}`, {
            method: 'DELETE'
        });

        const data = await response.json();

        if (data.success) {
            // Reload conversations list
            await openConversationsModal();
        } else {
            alert('Failed to delete conversation: ' + (data.error || 'Unknown error'));
        }
    } catch (error) {
        console.error('Failed to delete conversation:', error);
        alert('Failed to delete conversation. Please try again.');
    }
}

/**
 * Delete all conversations
 */
async function deleteAllConversations() {
    if (!confirm('Are you sure you want to delete ALL conversations? This action cannot be undone.')) {
        return;
    }

    if (!confirm('This will permanently delete all your conversation history. Are you absolutely sure?')) {
        return;
    }

    try {
        const response = await fetch('/api/conversations/all', {
            method: 'DELETE'
        });

        const data = await response.json();

        if (data.success) {
            alert(`Deleted ${data.deletedCount} conversation(s)`);
            // Reload conversations list
            await openConversationsModal();
        } else {
            alert('Failed to delete conversations: ' + (data.error || 'Unknown error'));
        }
    } catch (error) {
        console.error('Failed to delete all conversations:', error);
        alert('Failed to delete conversations. Please try again.');
    }
}

// Set up event listeners for conversations modals
document.addEventListener('DOMContentLoaded', () => {
    // Close buttons
    const closeConversationsBtn = document.getElementById('close-conversations-modal');
    const closeDetailBtn = document.getElementById('close-conversation-detail-modal');

    if (closeConversationsBtn) {
        closeConversationsBtn.addEventListener('click', closeConversationsModal);
    }

    if (closeDetailBtn) {
        closeDetailBtn.addEventListener('click', closeConversationDetailModal);
    }

    // Close modals when clicking outside
    const conversationsModal = document.getElementById('conversations-modal');
    const detailModal = document.getElementById('conversation-detail-modal');

    if (conversationsModal) {
        conversationsModal.addEventListener('click', (e) => {
            if (e.target === conversationsModal) {
                closeConversationsModal();
            }
        });
    }

    if (detailModal) {
        detailModal.addEventListener('click', (e) => {
            if (e.target === detailModal) {
                closeConversationDetailModal();
            }
        });
    }

    // Escape key to close modals
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
            if (detailModal && detailModal.classList.contains('show')) {
                closeConversationDetailModal();
            } else if (conversationsModal && conversationsModal.classList.contains('show')) {
                closeConversationsModal();
            }
        }
    });
});
