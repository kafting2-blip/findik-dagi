import asyncio
import os
import edge_tts

OUT_DIR = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "public", "audio")
os.makedirs(OUT_DIR, exist_ok=True)

VOICE = "tr-TR-AhmetNeural"
CLIPS = [
    ("haydin_1.mp3", "Haydin yöğmiyiciler!", "+6%", "+8Hz", "+10%"),
    ("haydin_2.mp3", "Haydin yöğmiyiciler! Fındık dağı eriyecek bugün!", "+8%", "+6Hz", "+10%"),
    ("haydin_3.mp3", "Ha gayret uşaklar, haydin yöğmiyiciler!", "+7%", "+8Hz", "+10%"),
]

async def generate():
    for filename, text, rate, pitch, volume in CLIPS:
        out_path = os.path.join(OUT_DIR, filename)
        print(f"Generating {out_path} -> {text}")
        comm = edge_tts.Communicate(text=text, voice=VOICE, rate=rate, pitch=pitch, volume=volume)
        await comm.save(out_path)
        size = os.path.getsize(out_path)
        print(f"  Saved {filename} ({size} bytes)")

if __name__ == "__main__":
    asyncio.run(generate())
