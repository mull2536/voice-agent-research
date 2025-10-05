// client/js/audioRecorder.js - Silero VAD implementation (production-ready)

class AudioRecorder {
    constructor(socket) {
        this.socket = socket;
        this.mediaRecorder = null;
        this.audioContext = null;
        this.isRecording = false;
        this.audioChunks = [];
        this.autoRecordingEnabled = true;
        this.manualStopRequested = false;

        // VAD settings - will be updated from settings manager
        this.vadSettings = {
            speechThreshold: 0.5,     // Silero probability threshold
            minSpeechFrames: 5,       // Frames to confirm speech start
            redemptionFrames: 20,     // Frames of silence to stop
            frameSamples: 1024,       // Standard frame size
            sampleRate: 16000
        };

        // VAD state
        this.isSpeaking = false;
        this.speechFrames = 0;
        this.silenceFrames = 0;

        // Silero VAD
        this.vadModel = null;
        this.vadReady = false;
        this.audioBuffer = [];
        this.sileroFrameSize = 512;

        // Soundwave visualizer
        this.visualizer = null;

        // Suppress console warnings
        this.originalWarn = console.warn;
        this.suppressDeprecationWarning();

        this.initializeVAD();
        this.setupSocketListeners();
        this.initializeVisualizer();
    }

    initializeVisualizer() {
        // Initialize visualizer when available
        if (window.SoundwaveVisualizer) {
            this.visualizer = new SoundwaveVisualizer('soundwave-canvas');
        } else {
            // Retry after a short delay if not loaded yet
            setTimeout(() => this.initializeVisualizer(), 100);
        }
    }

    updateVadSettings(settings) {
        if (settings) {
            // Convert milliseconds to frames (16000Hz = 16 samples per ms, 1024 samples per frame = ~64ms per frame)
            const msPerFrame = this.vadSettings.frameSamples / this.vadSettings.sampleRate * 1000; // ~64ms
            
            if (settings.speechSensitivity !== undefined) {
                this.vadSettings.speechThreshold = settings.speechSensitivity;
            }
            if (settings.minimumSpeechDuration !== undefined) {
                this.vadSettings.minSpeechFrames = Math.round(settings.minimumSpeechDuration / msPerFrame);
            }
            if (settings.silenceDuration !== undefined) {
                this.vadSettings.redemptionFrames = Math.round(settings.silenceDuration / msPerFrame);
            }
        }
    }
    
    async initializeVAD() {
        try {
            // Load ONNX Runtime
            if (!window.ort) {
                const script = document.createElement('script');
                script.src = 'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.16.0/dist/ort.min.js';
                document.head.appendChild(script);
                
                await new Promise((resolve, reject) => {
                    script.onload = resolve;
                    script.onerror = reject;
                    setTimeout(reject, 10000);
                });
            }

            // Configure ONNX to suppress warnings
            ort.env.wasm.numThreads = 1;
            ort.env.logLevel = 'error';
            
            // Load Silero VAD model
            const modelUrl = '/models/silero_vad.onnx';
            
            this.vadModel = await ort.InferenceSession.create(modelUrl, {
                executionProviders: ['wasm'],
                graphOptimizationLevel: 'all',
                logSeverityLevel: 3
            });
            
            // Initialize model states
            this.h = new Float32Array(2 * 64).fill(0);
            this.c = new Float32Array(2 * 64).fill(0);
            
            this.vadReady = true;
            console.log('✅ Silero VAD ready');
            
        } catch (error) {
            console.error('VAD initialization failed:', error);
            this.vadReady = false;
        }
    }

    suppressDeprecationWarning() {
        const self = this;
        console.warn = function(...args) {
            if (args[0] && typeof args[0] === 'string' && args[0].includes('ScriptProcessorNode')) {
                return;
            }
            self.originalWarn.apply(console, args);
        };
    }

    setupSocketListeners() {
        this.socket.on('start-client-recording', (settings) => {
            // Settings ignored for now - using hardcoded values
            this.startRecording();
        });

        this.socket.on('stop-client-recording', () => {
            this.stopRecording();
        });

        this.socket.on('auto-start-recording', () => {
            if (this.autoRecordingEnabled && !this.isRecording) {
                this.socket.emit('start-recording');
            }
        });
        
        // Also listen for direct stop-recording from compose button
        this.socket.on('stop-recording', () => {
            this.stopRecording();
        });
    }

    async startRecording() {
        try {
            this.manualStopRequested = false;

            const stream = await navigator.mediaDevices.getUserMedia({
                audio: {
                    echoCancellation: true,
                    noiseSuppression: true,
                    autoGainControl: true,
                    sampleRate: 16000
                }
            });

            this.audioContext = new (window.AudioContext || window.webkitAudioContext)({
                sampleRate: 16000
            });
            
            const source = this.audioContext.createMediaStreamSource(stream);
            const scriptProcessor = this.audioContext.createScriptProcessor(
                this.vadSettings.frameSamples,
                1,
                1
            );

            source.connect(scriptProcessor);
            scriptProcessor.connect(this.audioContext.destination);

            this.mediaRecorder = new MediaRecorder(stream, {
                mimeType: 'audio/webm'
            });

            this.audioChunks = [];
            this.mediaRecorder.ondataavailable = (event) => {
                if (event.data.size > 0) {
                    this.audioChunks.push(event.data);
                }
            };

            this.mediaRecorder.onstop = () => {
                if (this.audioChunks.length > 0) {
                    this.sendPendingAudio();
                }
            };

            scriptProcessor.onaudioprocess = async (event) => {
                if (!this.isRecording) return;
                
                const inputData = event.inputBuffer.getChannelData(0);
                
                if (this.vadReady) {
                    await this.processVADWithSilero(inputData);
                } else {
                    this.processVADFallback(inputData);
                }
            };

            this.isRecording = true;
            this.socket.emit('recording-status', { status: 'listening' });
            console.log('🎙️ Recording started');

            // Start visualizer
            if (this.visualizer) {
                this.visualizer.start();
            }

        } catch (error) {
            console.error('Failed to start recording:', error);
            this.socket.emit('recording-error', { error: error.message });
        }
    }

    async processVADWithSilero(audioData) {
        try {
            // Buffer audio data
            this.audioBuffer.push(...audioData);
            
            // Process complete 512-sample frames
            while (this.audioBuffer.length >= this.sileroFrameSize) {
                const frameData = new Float32Array(this.audioBuffer.splice(0, this.sileroFrameSize));
                
                // Prepare tensors
                const inputTensor = new ort.Tensor('float32', frameData, [1, frameData.length]);
                const hTensor = new ort.Tensor('float32', this.h, [2, 1, 64]);
                const cTensor = new ort.Tensor('float32', this.c, [2, 1, 64]);
                const srTensor = new ort.Tensor('int64', new BigInt64Array([BigInt(16000)]));
                
                // Run inference
                const feeds = {
                    'input': inputTensor,
                    'h': hTensor,
                    'c': cTensor,
                    'sr': srTensor
                };
                
                const results = await this.vadModel.run(feeds);
                
                // Get speech probability and update states
                const speechProb = results.output.data[0];
                this.h = new Float32Array(results.hn.data);
                this.c = new Float32Array(results.cn.data);

                // Update visualizer with audio level
                if (this.visualizer) {
                    this.visualizer.updateAudioLevel(speechProb);
                }

                // Determine if speech
                const isSpeech = speechProb > this.vadSettings.speechThreshold;
                this.handleVADDecision(isSpeech, speechProb);
            }
            
        } catch (error) {
            console.error('Silero VAD error:', error);
            this.processVADFallback(audioData);
        }
    }

    processVADFallback(audioData) {
        // Simple energy-based fallback
        let sum = 0;
        for (let i = 0; i < audioData.length; i++) {
            sum += audioData[i] * audioData[i];
        }
        const energy = Math.sqrt(sum / audioData.length) * 100;

        // Update visualizer with audio level (normalize energy to 0-1)
        if (this.visualizer) {
            this.visualizer.updateAudioLevel(Math.min(1, energy / 2));
        }

        const isSpeech = energy > 0.5;
        this.handleVADDecision(isSpeech, energy);
    }

    handleVADDecision(isSpeech, confidence) {
        if (isSpeech) {
            if (!this.isSpeaking) {
                this.speechFrames++;
                if (this.speechFrames >= this.vadSettings.minSpeechFrames) {
                    this.isSpeaking = true;
                    this.speechFrames = 0;
                    this.silenceFrames = 0;
                    
                    console.log('🎤 Speech detected');
                    
                    if (this.mediaRecorder && this.mediaRecorder.state === 'inactive') {
                        this.mediaRecorder.start();
                        this.socket.emit('recording-status', { status: 'recording' });
                    }
                }
            } else {
                this.silenceFrames = 0;
            }
        } else {
            if (this.isSpeaking) {
                this.silenceFrames++;
                if (this.silenceFrames >= this.vadSettings.redemptionFrames) {
                    this.isSpeaking = false;
                    this.silenceFrames = 0;
                    
                    console.log('🔇 Speech ended');
                    
                    if (this.mediaRecorder && this.mediaRecorder.state === 'recording') {
                        this.mediaRecorder.stop();
                        this.socket.emit('recording-status', { status: 'listening' });
                        
                        // Auto-restart logic - same as old code
                        if (this.autoRecordingEnabled && !this.manualStopRequested) {
                            setTimeout(() => {
                                if (this.isRecording && !this.manualStopRequested && this.mediaRecorder) {
                                    // Keep listening for next speech
                                    console.log('👂 Auto-recording enabled, listening for next utterance...');
                                }
                            }, 100);
                        } else {
                            console.log('⏸️ Auto-recording disabled, staying stopped');
                            // When autoRecording is disabled, we should stop the whole recording
                            this.stopRecording();
                        }
                    }
                }
            } else {
                this.speechFrames = 0;
            }
        }
    }

    async sendPendingAudio() {
        if (this.audioChunks.length === 0) return;

        const audioBlob = new Blob(this.audioChunks, { type: 'audio/webm' });
        this.audioChunks = [];

        const reader = new FileReader();
        reader.onloadend = () => {
            const base64Audio = reader.result.split(',')[1];
            this.socket.emit('audio-data', { 
                audio: base64Audio,
                finalChunk: true
            });
        };
        reader.readAsDataURL(audioBlob);
    }

    async stopRecording() {
        this.manualStopRequested = true;
        
        if (!this.isRecording) {
            console.log('No recording to stop');
            return;
        }

        this.isRecording = false;

        // Stop MediaRecorder immediately if it's recording
        if (this.mediaRecorder) {
            if (this.mediaRecorder.state === 'recording') {
                this.mediaRecorder.stop();
                // This will trigger ondataavailable and then onstop, which calls sendPendingAudio
            } else if (this.mediaRecorder.state === 'inactive' && this.audioChunks.length > 0) {
                // If stopped but has pending audio, send it
                this.sendPendingAudio();
            }
            
            // Stop all tracks
            if (this.mediaRecorder.stream) {
                this.mediaRecorder.stream.getTracks().forEach(track => track.stop());
            }
        }

        // Disconnect audio nodes
        if (this.audioContext) {
            try {
                // Close the audio context to stop all processing
                await this.audioContext.close();
            } catch (error) {
                console.error('Error closing audio context:', error);
            }
        }

        // Reset VAD state
        this.isSpeaking = false;
        this.speechFrames = 0;
        this.silenceFrames = 0;
        this.audioBuffer = []; // Clear audio buffer
        if (this.vadReady) {
            this.h.fill(0);
            this.c.fill(0);
        }

        // Stop visualizer
        if (this.visualizer) {
            this.visualizer.stop();
        }

        this.socket.emit('recording-status', { status: 'stopped' });
        console.log('🛑 Recording stopped and cleaned up');
    }

    setAutoRecording(enabled) {
        this.autoRecordingEnabled = enabled;
    }
    
    // Public method to manually stop recording (for compose button)
    manualStop() {
        console.log('Manual stop requested');
        if (this.isRecording) {
            this.stopRecording();
        }
    }
    
    cleanup() {
        this.stopRecording();
        this.restoreConsoleWarn();
        
        if (this.audioContext) {
            this.audioContext.close();
            this.audioContext = null;
        }
    }
    
    restoreConsoleWarn() {
        if (this.originalWarn) {
            console.warn = this.originalWarn;
        }
    }
}

// Add to window for global access
window.AudioRecorder = AudioRecorder;