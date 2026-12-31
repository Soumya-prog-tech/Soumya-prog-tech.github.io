# Personal website

A minimal personal site. The home page is a single screen: a drone flies a racing line
through four gates, one for each area of work (Autonomy, Perception, Quant, AI Systems).
Hover a gate to look inside, click to fly through to that area's page.

Plain HTML, CSS and JavaScript. No build step.

## Edit the content

All text and projects live in [`assets/data.js`](assets/data.js). A project with
`status: "private"` shows "Code private" instead of a link.

## Run it locally

```bash
python3 -m http.server 8123
```

Then open http://127.0.0.1:8123.

## Layout

```
index.html            home: the gates animation (assets/gates.js)
autonomy/ perception/ quant/ ai-systems/
                      one page per area, drawn from data.js (assets/world.js)
writing/  about/      research notes and CV (placeholders for now)
assets/style.css      all styles, light and dark
```
