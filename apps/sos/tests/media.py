"""Generate a synthetic slide with an embedded narrated transition."""
from pathlib import Path
from PIL import Image,ImageDraw
import imageio_ffmpeg
import subprocess
from pptx import Presentation
from pptx.util import Inches

root = Path(".wrangler")
for index in (1,2):
    image = Image.new("RGB",(640,480),"white")
    draw = ImageDraw.Draw(image)
    if index == 1:
        draw.ellipse((160,110,480,430),fill="red")
    else:
        draw.rectangle((160,110,480,430),fill="blue")
    draw.text((200,20),f"STAGE {index}",fill="black",font_size=48)
    image.save(root/f"frame{index}.png")
clip=root/"fixture.mp4"
subprocess.run([imageio_ffmpeg.get_ffmpeg_exe(),"-loglevel","error","-y","-framerate","1/3","-i",str(root/"frame%d.png"),"-i",str(root/"speech.wav"),"-r","12","-pix_fmt","yuv420p",str(clip)],check=True)
deck=Presentation()
s=deck.slides.add_slide(deck.slide_layouts[6])
s.shapes.add_movie(str(clip),0,0,Inches(6),Inches(4),mime_type="video/mp4")
s.notes_slide.notes_text_frame.text="Observe both stages."
deck.save(root/"fixture.pptx")
