# Shotmark

Draw Yandex Screenshots–style annotations over a screenshot using a JSON recipe. Shotmark runs locally. The CLI uses Sharp to render the image, and the same JavaScript file provides a Canvas API for browsers.

## Install the CLI

Use Node.js 20.9 or later. npm installs Sharp and its native runtime for your platform.

```sh
npm install --global git+https://github.com/mythli/shotmark.git
shotmark demo preview.png
```

## Annotate a screenshot

```sh
shotmark tools
shotmark example > recipe.json
shotmark render input.png annotated.png recipe.json
```

`shotmark tools` lists the drawing options for arrows, lines, shapes, text, markers, mosaic blur, cropping, image insertion, and solid redaction. The CLI reads PNG, JPEG, or WebP and writes PNG or JPEG. Pass `-` as the recipe argument to read JSON from standard input.

```json
{
  "pixelRatio": 1,
  "annotations": [
    { "type": "arrow", "from": [40, 100], "to": [180, 60], "style": "tapered" },
    { "type": "text", "position": [16, 110], "text": "Open settings", "background": "dark", "color": "white" }
  ]
}
```

Coordinates and explicit sizes are in image pixels. Annotations are applied in order. A crop resets the origin for the operations that follow it. `pixelRatio` scales the tool presets and defaults to 2. Relative paths for inserted images resolve from the recipe's directory, or from the current directory when using standard input.

## Use as a library

Install Shotmark in your project with `npm install git+https://github.com/mythli/shotmark.git`.

```js
import { renderFile } from '@mythli/shotmark';

await renderFile('input.png', 'annotated.png', {
  annotations: [{ type: 'ellipse', bounds: [64, 32, 180, 60] }]
});
```

In a browser, import `renderCanvas` from `shotmark.mjs` and call `renderCanvas(image, recipe)` to get an annotated canvas. Supply decoded images for insertion in an optional third argument keyed by the recipe's `src` values. Text appearance depends on the fonts available on the machine.
