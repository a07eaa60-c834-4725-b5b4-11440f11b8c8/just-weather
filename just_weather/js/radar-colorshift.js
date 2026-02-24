/**
 * Custom Leaflet TileLayer that shifts blue radar pixels to green.
 *
 * RainViewer discontinued all color schemes except Universal Blue (Jan 2026).
 * This layer replicates the old scheme 4 appearance (green rain, yellow/red
 * intensity) by remapping blue-dominant pixels to green.
 *
 * Transform (blue-dominant pixels only):
 *   G ← old B   (green inherits blue's intensity)
 *   B ← old R   (blue crushed to red's value, which is near-zero for rain)
 *
 * Result on dark map background at 75% opacity:
 *   Very light rain: #97d097  pale sage green
 *   Light rain:      #57d057  medium green
 *   Medium rain:     #10a410  deep green
 *   Heavy rain:      #106610  dark forest green
 *   Yellow/red:      unchanged (not blue-dominant)
 */
L.TileLayer.RadarColorShift = L.TileLayer.extend({
    createTile: function (coords, done) {
        var tile = document.createElement('canvas');
        var size = this.getTileSize();
        tile.width = size.x;
        tile.height = size.y;

        var url = this.getTileUrl(coords);

        fetch(url)
            .then(function (res) {
                if (!res.ok) throw new Error(res.status);
                return res.blob();
            })
            .then(function (blob) {
                return createImageBitmap(blob);
            })
            .then(function (bitmap) {
                var ctx = tile.getContext('2d');
                ctx.drawImage(bitmap, 0, 0, size.x, size.y);

                var imageData = ctx.getImageData(0, 0, size.x, size.y);
                var d = imageData.data;

                for (var i = 0; i < d.length; i += 4) {
                    if (d[i + 3] === 0) continue; // skip transparent

                    var r = d[i];
                    var g = d[i + 1];
                    var b = d[i + 2];

                    // 1. Is it a Blue/Cyan pixel? (Catches both Rain and Snow)
                    if (b > r && b >= g) {       
                        
                        // 2. Differentiate Rain vs Snow
                        // Rain is highly saturated (r * 4 < b) OR highly Cyan-leaning ((g - r) * 3 > b)
                        // Snow is grayish/pure blue, meaning Green and Red values are much closer together.
                        if (r * 4 < b || (g - r) * 3 > b) {
                            d[i + 1] = b;           // G ← old B
                            d[i + 2] = r;           // B ← old R (crushes blue)
                        }
                    }
                }

                ctx.putImageData(imageData, 0, 0);
                done(null, tile);
            })
            .catch(function () {
                done(null, tile);
            });

        return tile;
    }
});