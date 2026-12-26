export class WavEncoder {
    constructor() {
        this.sampleRate = 44100;
        this.numChannels = 2;
        this.bitsPerSample = 16;
    }

    encode(audioBuffer) {
        const numChannels = audioBuffer.numberOfChannels;
        const sampleRate = audioBuffer.sampleRate;
        const length = audioBuffer.length;

        // Calculate file size
        const bytesPerSample = this.bitsPerSample / 8;
        const dataSize = length * numChannels * bytesPerSample;
        const headerSize = 44;
        const totalSize = headerSize + dataSize;

        // Create ArrayBuffer
        const arrayBuffer = new ArrayBuffer(totalSize);
        const view = new DataView(arrayBuffer);

        // Write RIFF header
        this.writeString(view, 0, 'RIFF');
        view.setUint32(4, totalSize - 8, true); // File size - 8
        this.writeString(view, 8, 'WAVE');

        // Write fmt chunk
        this.writeString(view, 12, 'fmt ');
        view.setUint32(16, 16, true); // Subchunk1Size (16 for PCM)
        view.setUint16(20, 1, true); // AudioFormat (1 = PCM)
        view.setUint16(22, numChannels, true); // NumChannels
        view.setUint32(24, sampleRate, true); // SampleRate
        view.setUint32(28, sampleRate * numChannels * bytesPerSample, true); // ByteRate
        view.setUint16(32, numChannels * bytesPerSample, true); // BlockAlign
        view.setUint16(34, this.bitsPerSample, true); // BitsPerSample

        // Write data chunk header
        this.writeString(view, 36, 'data');
        view.setUint32(40, dataSize, true); // Subchunk2Size

        // Write audio data
        let offset = 44;
        const channelData = [];
        for (let i = 0; i < numChannels; i++) {
            channelData.push(audioBuffer.getChannelData(i));
        }

        for (let i = 0; i < length; i++) {
            for (let ch = 0; ch < numChannels; ch++) {
                const sample = Math.max(-1, Math.min(1, channelData[ch][i]));
                const intSample = sample < 0 ? sample * 0x8000 : sample * 0x7FFF;
                view.setInt16(offset, intSample, true);
                offset += 2;
            }
        }

        return new Blob([arrayBuffer], { type: 'audio/wav' });
    }

    writeString(view, offset, string) {
        for (let i = 0; i < string.length; i++) {
            view.setUint8(offset + i, string.charCodeAt(i));
        }
    }

    // Alternative: encode as Float32 WAV (for higher quality)
    encodeFloat32(audioBuffer) {
        const numChannels = audioBuffer.numberOfChannels;
        const sampleRate = audioBuffer.sampleRate;
        const length = audioBuffer.length;

        const bytesPerSample = 4; // 32-bit float
        const dataSize = length * numChannels * bytesPerSample;
        const headerSize = 44;
        const totalSize = headerSize + dataSize;

        const arrayBuffer = new ArrayBuffer(totalSize);
        const view = new DataView(arrayBuffer);

        // RIFF header
        this.writeString(view, 0, 'RIFF');
        view.setUint32(4, totalSize - 8, true);
        this.writeString(view, 8, 'WAVE');

        // fmt chunk (format tag 3 = IEEE float)
        this.writeString(view, 12, 'fmt ');
        view.setUint32(16, 16, true);
        view.setUint16(20, 3, true); // AudioFormat (3 = IEEE float)
        view.setUint16(22, numChannels, true);
        view.setUint32(24, sampleRate, true);
        view.setUint32(28, sampleRate * numChannels * bytesPerSample, true);
        view.setUint16(32, numChannels * bytesPerSample, true);
        view.setUint16(34, 32, true); // BitsPerSample

        // data chunk
        this.writeString(view, 36, 'data');
        view.setUint32(40, dataSize, true);

        // Write float32 data
        let offset = 44;
        const channelData = [];
        for (let i = 0; i < numChannels; i++) {
            channelData.push(audioBuffer.getChannelData(i));
        }

        for (let i = 0; i < length; i++) {
            for (let ch = 0; ch < numChannels; ch++) {
                const sample = Math.max(-1, Math.min(1, channelData[ch][i]));
                view.setFloat32(offset, sample, true);
                offset += 4;
            }
        }

        return new Blob([arrayBuffer], { type: 'audio/wav' });
    }

    // Utility: create a download link for a blob
    downloadBlob(blob, filename) {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        a.style.display = 'none';
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
    }

    // Utility: get WAV duration from blob
    async getDuration(blob) {
        return new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = (e) => {
                const view = new DataView(e.target.result);
                // Check RIFF header
                if (this.readString(view, 0, 4) !== 'RIFF') {
                    reject(new Error('Not a valid WAV file'));
                    return;
                }
                if (this.readString(view, 8, 4) !== 'WAVE') {
                    reject(new Error('Not a valid WAV file'));
                    return;
                }

                // Find data chunk
                let offset = 12;
                while (offset < view.byteLength - 8) {
                    const chunkId = this.readString(view, offset, 4);
                    const chunkSize = view.getUint32(offset + 4, true);
                    if (chunkId === 'data') {
                        const sampleRate = view.getUint32(24, true);
                        const numChannels = view.getUint16(22, true);
                        const bitsPerSample = view.getUint16(34, true);
                        const bytesPerSample = bitsPerSample / 8;
                        const duration = chunkSize / (sampleRate * numChannels * bytesPerSample);
                        resolve(duration);
                        return;
                    }
                    offset += 8 + chunkSize;
                }
                reject(new Error('Data chunk not found'));
            };
            reader.onerror = () => reject(new Error('Failed to read file'));
            reader.readAsArrayBuffer(blob.slice(0, 100)); // Only need header
        });
    }

    readString(view, offset, length) {
        let str = '';
        for (let i = 0; i < length; i++) {
            str += String.fromCharCode(view.getUint8(offset + i));
        }
        return str;
    }
}

// Legacy function export for backward compatibility
export function encodeWAV(audioBuffer) {
    const encoder = new WavEncoder();
    return encoder.encode(audioBuffer);
}

export function downloadWAV(audioBuffer, filename) {
    const encoder = new WavEncoder();
    const blob = encoder.encode(audioBuffer);
    encoder.downloadBlob(blob, filename);
}