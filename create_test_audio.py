import wave
import struct
import math

# Generate a simple test tone
sample_rate = 44100
duration = 3.0
frequency = 440.0  # A4
amplitude = 0.5

with wave.open('public/modules/acoustic-room/test-tone.wav', 'wb') as wav:
    wav.setnchannels(2)
    wav.setsampwidth(2)
    wav.setframerate(sample_rate)

    for i in range(int(sample_rate * duration)):
        t = i / sample_rate
        value = int(amplitude * 32767 * math.sin(2 * math.pi * frequency * t))
        wav.writeframes(struct.pack('<hh', value, value))
print('Created test-tone.wav')