from PIL import Image, ImageDraw
import os
OUT='/home/user/zilloagent/couch-game/app/resources'
os.makedirs(OUT, exist_ok=True)
def bg(d,w,h):
    for y in range(h):
        t=y/h; r=int(0x2a+(0x1b-0x2a)*t); g=int(0x1d+(0x14-0x1d)*t); b=int(0x12+(0x10-0x12)*t)
        d.line([(0,y),(w,y)], fill=(r,g,b))
def couch(d,cx,cy,s):
    gold=(230,190,90); dark=(90,60,30)
    # back
    d.rounded_rectangle([cx-s, cy-s*0.7, cx+s, cy+s*0.15], radius=s*0.28, fill=gold)
    # seat
    d.rounded_rectangle([cx-s*1.08, cy-s*0.05, cx+s*1.08, cy+s*0.55], radius=s*0.24, fill=(210,165,70))
    # arms
    d.rounded_rectangle([cx-s*1.15, cy-s*0.3, cx-s*0.78, cy+s*0.55], radius=s*0.22, fill=gold)
    d.rounded_rectangle([cx+s*0.78, cy-s*0.3, cx+s*1.15, cy+s*0.55], radius=s*0.22, fill=gold)
    # cushion split
    d.line([(cx,cy-s*0.05),(cx,cy+s*0.5)], fill=dark, width=max(2,int(s*0.04)))
    # legs
    for lx in (cx-s*0.85, cx+s*0.85):
        d.rectangle([lx-s*0.06, cy+s*0.5, lx+s*0.06, cy+s*0.72], fill=dark)
def crown(d,cx,cy,s):
    c=(255,215,80); pts=[(cx-s,cy+s*0.5),(cx-s,cy-s*0.2),(cx-s*0.5,cy+s*0.15),(cx,cy-s*0.55),(cx+s*0.5,cy+s*0.15),(cx+s,cy-s*0.2),(cx+s,cy+s*0.5)]
    d.polygon(pts, fill=c)
    d.rectangle([cx-s,cy+s*0.5,cx+s,cy+s*0.75], fill=c)
# icon 1024
W=1024; img=Image.new('RGB',(W,W)); d=ImageDraw.Draw(img); bg(d,W,W)
crown(d, W*0.5, W*0.26, W*0.16)
couch(d, W*0.5, W*0.62, W*0.26)
img.save(OUT+'/icon.png')
img.save(OUT+'/icon-foreground.png')  # adaptive (android) uses padding; reuse
# icon-only transparent foreground for android adaptive (centered, padded)
fg=Image.new('RGBA',(W,W),(0,0,0,0)); d2=ImageDraw.Draw(fg)
crown(d2, W*0.5, W*0.30, W*0.13); couch(d2, W*0.5, W*0.60, W*0.21)
fg.save(OUT+'/icon-foreground.png')
bgimg=Image.new('RGB',(W,W),(0x1b,0x14,0x10)); bgimg.save(OUT+'/icon-background.png')
# splash 2732x2732
S=2732; sp=Image.new('RGB',(S,S)); d3=ImageDraw.Draw(sp); bg(d3,S,S)
crown(d3, S*0.5, S*0.40, S*0.09); couch(d3, S*0.5, S*0.56, S*0.15)
sp.save(OUT+'/splash.png'); sp.save(OUT+'/splash-dark.png')
print('icons+splash written to', OUT, os.listdir(OUT))
