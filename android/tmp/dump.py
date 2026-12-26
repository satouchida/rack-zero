
import base64,glob,io
from PIL import Image
for f in sorted(glob.glob('shots/*.png')):
    try:
        i=Image.open(f).convert('RGB'); i.thumbnail((560,900)); b=io.BytesIO(); i.save(b,'JPEG',quality=60)
        d=base64.b64encode(b.getvalue()).decode()
        for k in range(0,len(d),4000): print('IMG',f[6:-4],d[k:k+4000])
    except Exception as e: print('noimg',f,e)
