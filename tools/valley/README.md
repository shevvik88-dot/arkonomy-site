# The valley's 3D set

How the cars (`cars.py`), road, camp, harbour and lighthouse in `assets/valley/` were made. Not part of the site.
Needs Python 3.13 with `pip install bpy==5.2.6 pillow numpy` and Node. `W` is any empty folder, its name ends with `/`.

```
git archive 17c4aef assets/valley | tar x -C $W          # the first set: banks, trees, house, lanterns
node tools/valley/extract.mjs $W/assets/valley $W
python tools/valley/land.py $W assets/valley/land.js     # road and clearings
python tools/valley/build.py $W 1024 160                 # shapes and recorded light, about two minutes
python tools/valley/pack.py $W assets/valley/ 76 $W/assets/valley/
```

`sign.json` is the outline of the Arkonomy sign: it is cut as a shape, so it stays sharp at any size.

The first set's own source (mountains, sky, trees, house, boat, lanterns) was never saved here, only what it exported.
