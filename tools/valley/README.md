# The valley's 3D set

How the cars (`cars.py`), road, camp, harbour and lighthouse in `assets/valley/` were made. Not part of the site.
Needs Python 3.13 with `pip install bpy==5.2.6 pillow numpy` and Node. `W` is any empty folder, its name ends with `/`.

```
git archive 17c4aef assets/valley | tar x -C $W          # the first set: banks, trees, house, lanterns
node tools/valley/extract.mjs $W/assets/valley $W
mkdir $W/loose && cp $W/assets/valley/* $W/loose && rm $W/loose/props-*.webp
cp assets/valley/still-*.webp $W/loose                   # the still pictures are photographs of the finished page
python tools/valley/land.py $W $W/loose/land.js          # road and clearings
python tools/valley/build.py $W 1024 160                 # shapes and recorded light, about two minutes
python tools/valley/pack.py $W $W/loose/ $W/assets/valley/
python tools/valley/squeeze.py $W/loose/ assets/valley/  # small files for the page
```

`sign.json` is the outline of the Arkonomy sign: it is cut as a shape, so it stays sharp at any size.

The first set's own source (mountains, sky, trees, house, boat, lanterns) was never saved here, only what it exported.
