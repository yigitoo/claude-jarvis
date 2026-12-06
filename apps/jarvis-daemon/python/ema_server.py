"""Turkish speech for Jarvis: EMA Lightning (8.6M params, Apache-2.0) behind a tiny loopback HTTP server.

The daemon starts it on demand (speech/tts/ema.ts) and stops it when idle:

    python ema_server.py --port 8765 [--pitch -5]

GET /                    -> {"ok": true}        (health)
POST /v1/audio/speech    {"input": "...", "speed": 1.0}  -> audio/wav (16-bit mono)

EMA has one voice, a high one. --pitch lowers it by that many semitones (phase vocoder + resample,
numpy only) so it sits closer to Jarvis's English voice; 0 keeps it as is.

Binds to 127.0.0.1 only and sends no CORS headers, so web pages cannot call it.
"""

import argparse
import io
import json
import os
import sys
import tempfile
import threading
import wave
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

import numpy as np

MAX_BODY = 64 * 1024
SAMPLE_RATE = 48000  # EMA's native rate
N_FFT = 1024
HOP = 256


def _stft(x):
    win = np.hanning(N_FFT)
    x = np.pad(x, (N_FFT // 2, N_FFT // 2))
    frames = 1 + (len(x) - N_FFT) // HOP
    idx = np.arange(N_FFT)[None, :] + HOP * np.arange(frames)[:, None]
    return np.fft.rfft(x[idx] * win, axis=1), win


def _istft(spec, win, length):
    frames = spec.shape[0]
    out = np.zeros(N_FFT + HOP * (frames - 1))
    norm = np.zeros_like(out)
    chunks = np.fft.irfft(spec, n=N_FFT, axis=1) * win
    for i in range(frames):
        out[i * HOP : i * HOP + N_FFT] += chunks[i]
        norm[i * HOP : i * HOP + N_FFT] += win**2
    out /= np.maximum(norm, 1e-8)
    out = out[N_FFT // 2 :]
    return out[:length] if len(out) >= length else np.pad(out, (0, length - len(out)))


def _time_stretch(x, rate):
    """Phase vocoder: same pitch, len(x)/rate samples."""
    spec, win = _stft(x)
    steps = np.arange(0, spec.shape[0] - 1, rate)
    expected = np.linspace(0, np.pi * HOP, spec.shape[1])
    phase = np.angle(spec[0])
    out = np.empty((len(steps), spec.shape[1]), dtype=complex)
    for i, t in enumerate(steps):
        a, b = spec[int(t)], spec[int(t) + 1]
        frac = t - int(t)
        out[i] = ((1 - frac) * np.abs(a) + frac * np.abs(b)) * np.exp(1j * phase)
        d = np.angle(b) - np.angle(a) - expected
        d -= 2 * np.pi * np.round(d / (2 * np.pi))
        phase += expected + d
    return _istft(out, win, int(round(len(x) / rate)))


def pitch_shift(x, semitones):
    if not semitones:
        return x
    ratio = 2.0 ** (semitones / 12.0)
    stretched = _time_stretch(x, 1.0 / ratio)  # longer when going down
    pos = np.arange(len(x)) * (len(stretched) / len(x))
    return np.interp(pos, np.arange(len(stretched)), stretched)


def wav_bytes(pcm, sr):
    buf = io.BytesIO()
    with wave.open(buf, "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(sr)
        w.writeframes((np.clip(pcm, -1, 1) * 32767).astype("<i2").tobytes())
    return buf.getvalue()


def synthesize(tts, text, speed, semitones):
    fd, path = tempfile.mkstemp(suffix=".wav", prefix="jarvis-ema-")
    os.close(fd)
    try:
        tts.say(text, speed=speed, sample_rate=SAMPLE_RATE, path=path)
        with wave.open(path) as w:
            sr, width, n = w.getframerate(), w.getsampwidth(), w.getnframes()
            raw = w.readframes(n)
    finally:
        try:
            os.unlink(path)
        except OSError:
            pass
    if width != 2:
        raise RuntimeError(f"unexpected sample width {width}")
    x = np.frombuffer(raw, "<i2").astype(np.float64) / 32768.0
    y = pitch_shift(x, semitones)
    peak = np.max(np.abs(y)) if len(y) else 0
    if peak > 0.99:
        y = y * (0.99 / peak)
    return wav_bytes(y, sr)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--port", type=int, required=True)
    ap.add_argument("--pitch", type=float, default=0.0, help="semitones, negative = lower")
    args = ap.parse_args()

    from ema_lightning import EMA

    tts = EMA(device=os.environ.get("JARVIS_EMA_DEVICE", "cpu"))
    synthesize(tts, "Hazırım.", 1.0, args.pitch)  # warm up: weights and the first graph
    lock = threading.Lock()  # one synthesis at a time

    class Handler(BaseHTTPRequestHandler):
        def log_message(self, *a):
            pass

        def send(self, code, body, ctype):
            self.send_response(code)
            self.send_header("Content-Type", ctype)
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)

        def do_GET(self):
            if self.path == "/":
                return self.send(200, b'{"ok":true}', "application/json")
            self.send(404, b"not found", "text/plain")

        def do_POST(self):
            if self.path != "/v1/audio/speech":
                return self.send(404, b"not found", "text/plain")
            n = int(self.headers.get("Content-Length") or 0)
            if n <= 0 or n > MAX_BODY:
                return self.send(400, b"bad body", "text/plain")
            try:
                req = json.loads(self.rfile.read(n))
                text = str(req["input"]).strip()
                speed = float(req.get("speed", 1.0))
            except Exception:
                return self.send(400, b"bad json", "text/plain")
            if not text:
                return self.send(400, b"empty input", "text/plain")
            try:
                with lock:
                    wav = synthesize(tts, text, max(0.5, min(2.0, speed)), args.pitch)
            except Exception as e:
                return self.send(500, str(e).encode()[:500], "text/plain")
            self.send(200, wav, "audio/wav")

    server = ThreadingHTTPServer(("127.0.0.1", args.port), Handler)
    print(f"ema_server listening on 127.0.0.1:{args.port}", flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass


if __name__ == "__main__":
    sys.exit(main())
