# Nettversjoner av tegningene

Lette JPEG-kopier (maks 1100 px brede) av PNG-filene i mappen over. De brukes av
3D-kortene og nærhetsvinduet fordi originalene er flere megabyte store.

Originalene i `assets/drawings/*.png` er fasiten og skal ikke slettes eller
overskrives. Når nye tegninger legges til, lag en kopi her:

```sh
for f in ../*.png; do
  b=$(basename "$f" .png)
  ffmpeg -y -i "$f" -vf "scale=1100:-2" -q:v 4 "$b.jpg"
done
```

Koden i `src/characters.js` bruker kopien når den finnes, og faller tilbake til
originalen hvis den mangler.
