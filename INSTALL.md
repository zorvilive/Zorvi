# Z26 Zorvi Fire TV

1. Extract the ZIP to Downloads. Copy the contents of its `GitHub` folder into your Zorvi repository root, keeping the files in `assets` inside the repository's `assets` directory. Commit those four files and wait for Render to deploy.
2. Reconnect your Fire TV with ADB if needed. For a ZIP extracted to `Downloads\Z26-Zorvi-Fire-TV`, run:

```powershell
& "$env:LOCALAPPDATA\Android\Sdk\platform-tools\adb.exe" install -r "$env:USERPROFILE\Downloads\Z26-Zorvi-Fire-TV\Zorvi-TV-1.2.apk"
```

3. When ADB reports `Success`, reopen Zorvi TV.

The TV player uses the remote's arrows and Select for playback navigation. It also responds to the Fire TV remote's Play/Pause, Rewind, and Fast Forward buttons. The timeline responds to Left and Right in 10-second steps. Use More to retry playback or choose another episode. The TV player uses CineSrc's documented controls for embedded playback and supports configured direct video. Source availability depends on the selected title.
