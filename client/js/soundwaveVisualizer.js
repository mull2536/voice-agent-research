// Soundwave Visualizer for Recording Button
class SoundwaveVisualizer {
    constructor(canvasId) {
        this.canvas = document.getElementById(canvasId);
        if (!this.canvas) {
            console.error('Soundwave canvas not found');
            return;
        }

        this.ctx = this.canvas.getContext('2d');
        this.isActive = false;
        this.animationFrame = null;
        this.bars = 20; // Number of bars in the visualization
        this.barHeights = new Array(this.bars).fill(0);
        this.targetHeights = new Array(this.bars).fill(0);
        this.audioLevel = 0;

        this.setupCanvas();
    }

    setupCanvas() {
        // Set canvas size to match button
        const resizeCanvas = () => {
            const rect = this.canvas.getBoundingClientRect();
            this.canvas.width = rect.width;
            this.canvas.height = rect.height;
        };

        resizeCanvas();
        window.addEventListener('resize', resizeCanvas);
    }

    start() {
        this.isActive = true;
        this.animate();
    }

    stop() {
        this.isActive = false;
        if (this.animationFrame) {
            cancelAnimationFrame(this.animationFrame);
            this.animationFrame = null;
        }
        // Clear canvas
        this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    }

    updateAudioLevel(level) {
        // level should be between 0 and 1
        this.audioLevel = Math.min(1, Math.max(0, level));

        // Update target heights for each bar with some randomness for organic feel
        for (let i = 0; i < this.bars; i++) {
            const baseHeight = this.audioLevel * 0.8;
            const randomVariation = (Math.random() - 0.5) * 0.4;
            this.targetHeights[i] = Math.max(0.05, baseHeight + randomVariation);
        }
    }

    animate() {
        if (!this.isActive) return;

        this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);

        const barWidth = this.canvas.width / this.bars;
        const maxHeight = this.canvas.height * 0.8;
        const centerY = this.canvas.height / 2;

        // Smooth interpolation of bar heights
        for (let i = 0; i < this.bars; i++) {
            // Lerp current height towards target height
            this.barHeights[i] += (this.targetHeights[i] - this.barHeights[i]) * 0.2;

            const barHeight = this.barHeights[i] * maxHeight;
            const x = i * barWidth + barWidth / 4;
            const width = barWidth / 2;

            // Draw bar centered vertically
            this.ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
            this.ctx.fillRect(
                x,
                centerY - barHeight / 2,
                width,
                barHeight
            );
        }

        this.animationFrame = requestAnimationFrame(() => this.animate());
    }
}

// Make it globally available
window.SoundwaveVisualizer = SoundwaveVisualizer;