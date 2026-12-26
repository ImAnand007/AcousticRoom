# AcousticRoom

AcousticRoom is a 3D listening-room simulator. Use it to compare speaker layouts and hear how changes in distance, direction and channel settings affect the stereo image through headphones.

## Run it

Open [index.html](index.html) in a desktop browser. The bundled page runs offline. To regenerate it after editing the source, install Node.js and run `node build.mjs` from the repository root.

## Set up a listening test

1. Put on headphones and start at a low volume. Choose a speaker layout and load an audio file from your computer.
2. Move speakers around the room and select a channel to adjust gain, delay, crossover or phase. Compare the settings using the same passage of audio.
3. Switch between stereo and binaural playback to compare the spatial effect. Save the setup as JSON, open the calibration report or export a 1–30 second WAV from the **Export** menu.

The browser renders the binaural mix from the virtual speaker positions. The room and calibration readings are simulated. Audio files are opened locally.

The room interface and audio code live under [public/modules/acoustic-room](public/modules/acoustic-room). [build.mjs](build.mjs) packages the standalone page.
