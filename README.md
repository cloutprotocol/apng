# NFT APNG/WebM CLI Converter

Convert PNG sequences to APNG or WebM (with alpha) optimized for NFTs at 1024x1024.

## Installation

```bash
npm install
npm link  # Makes 'nft-apng' command available globally
```

## Prerequisites

- **FFmpeg** must be installed with APNG and VP9 support

### Install FFmpeg:
- **macOS**: `brew install ffmpeg`
- **Ubuntu/Debian**: `sudo apt install ffmpeg`
- **Windows**: Download from [ffmpeg.org](https://ffmpeg.org/download.html)

Check installation:
```bash
nft-apng check
```

## Usage

### Basic APNG conversion (recommended for NFTs):
```bash
nft-apng convert -i "frames/frame_%04d.png" -o output.apng
```

### Advanced options:
```bash
nft-apng convert \
  -i "frames/frame_%04d.png" \
  -o output.apng \
  --format apng \
  --framerate 30 \
  --size 1024x1024 \
  --loop 0
```

### WebM with alpha (limited browser support):
```bash
nft-apng convert \
  -i "frames/frame_%04d.png" \
  -o output.webm \
  --format webm \
  --crf 15
```

## Options

| Option | Description | Default |
|--------|-------------|---------|
| `-i, --input` | Input PNG pattern (e.g., `frame_%04d.png`) | **Required** |
| `-o, --output` | Output file name | **Required** |
| `-f, --format` | Output format: `apng` or `webm` | `apng` |
| `-r, --framerate` | Frames per second | `30` |
| `-s, --size` | Output dimensions | `1024x1024` |
| `-l, --loop` | Loop count (0 = infinite) | `0` |
| `--crf` | WebM quality (0-63, lower = better) | `15` |
| `--no-optimize` | Skip optimization | false |

## Input Pattern Examples

- `frame_%04d.png` → frame_0001.png, frame_0002.png, ...
- `seq_%03d.png` → seq_001.png, seq_002.png, ...
- `img_%d.png` → img_1.png, img_2.png, ...

## Why APNG for NFTs?

✅ **Pros:**
- Full 24-bit color + 8-bit alpha transparency
- Works in `<img>` tags (treated as image, not video)
- Universal browser support (Chrome, Firefox, Safari, Edge)
- Single-file structure → easy IPFS pinning
- Lower gas fees (no sequence fragmentation)
- No fallback required

⚠️ **WebM Limitations:**
- Safari does not support WebM with alpha
- Requires `<video>` tag handling
- Better compression but needs fallbacks for NFT platforms

## IPFS Deployment

1. Convert your sequence to APNG
2. Upload to [Pinata](https://pinata.cloud) or [Infura](https://infura.io)
3. Get the IPFS CID (Content Identifier)
4. Reference in NFT metadata:
   ```json
   {
     "image": "ipfs://QmYourCIDHere/output.apng",
     "animation_url": "ipfs://QmYourCIDHere/output.apng"
   }
   ```

## Optimization Tips

- Keep files under 50-100MB for efficient IPFS upload
- Use `--framerate 24` or `--framerate 30` for smooth playback
- Test on OpenSea/Rarible preview before minting
- For longer animations, consider reducing resolution or framerate

## License

MIT
