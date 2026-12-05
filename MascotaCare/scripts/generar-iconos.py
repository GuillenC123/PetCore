"""Renderiza la huella Ionicons de la app. Requiere Pillow y npm install."""
import json
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont, ImageOps

ROOT = Path(__file__).resolve().parents[1]
VENDOR = ROOT / 'node_modules/@expo/vector-icons/build/vendor/react-native-vector-icons'
OUTPUT = ROOT / 'assets/images'
SIZE, SCALE = 1024, 3
code = json.loads((VENDOR / 'glyphmaps/Ionicons.json').read_text(encoding='utf-8'))['paw']
font = ImageFont.truetype(str(VENDOR / 'Fonts/Ionicons.ttf'), SIZE * SCALE)
box = font.getbbox(chr(code))
glyph = Image.new('L', (box[2] - box[0], box[3] - box[1]), 0)
ImageDraw.Draw(glyph).text((-box[0], -box[1]), chr(code), font=font, fill=255)
glyph = glyph.crop(glyph.getbbox())


def paw(width, color='#F7F8F2'):
    shape = glyph.copy()
    shape.thumbnail((width * SCALE, width * SCALE), Image.Resampling.LANCZOS)
    mask = Image.new('L', (SIZE * SCALE, SIZE * SCALE), 0)
    mask.paste(shape, ((mask.width - shape.width) // 2, (mask.height - shape.height) // 2))
    result = Image.new('RGBA', mask.size, color)
    result.putalpha(mask)
    return result.resize((SIZE, SIZE), Image.Resampling.LANCZOS)


gradient = Image.linear_gradient('L').resize((SIZE, SIZE))
background = ImageOps.colorize(gradient, '#207A70', '#103F3D').convert('RGB')
foreground = paw(560)
legacy = Image.alpha_composite(background.convert('RGBA'), paw(650)).convert('RGB')
legacy.save(OUTPUT / 'icon.png', optimize=True)
foreground.save(OUTPUT / 'android-icon-foreground.png', optimize=True)
background.save(OUTPUT / 'android-icon-background.png', optimize=True)
paw(560, '#FFFFFF').save(OUTPUT / 'android-icon-monochrome.png', optimize=True)
paw(650, '#FFFFFF').save(OUTPUT / 'splash-icon.png', optimize=True)
legacy.resize((64, 64), Image.Resampling.LANCZOS).save(OUTPUT / 'favicon.png', optimize=True)
print('Iconos PETCORE generados: general, adaptativo, monocromo, inicio y favicon.')
