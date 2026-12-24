# Drift-gamr

A first-person winter driving game for the browser, built with Three.js and Vite.

## Start

You need [Node.js](https://nodejs.org) 22.12 or newer.

- **Windows:** double-click `start.bat`. The first start takes a little longer.
- **Any system:**

```bash
npm install
npm start        # opens http://localhost:5173
```

If there is no `src` folder yet, run `npm run setup` before `npm start`.

## Build

```bash
npm run build    # writes the finished version to dist/
npm run preview  # opens it on http://localhost:4173
```

Opening `dist/index.html` by double-click does not work. Use `npm run preview`.

## Controls

| Key | Action |
|---|---|
| W, S or ↑, ↓ | gas, brake and reverse |
| A, D or ←, → | steer |
| Space | handbrake |
| E | wipers |
| R | restart |
| Esc or P | pause |
| M / H / L | sound / display / full screen |

Add `#sprint` to the address for the 2,500 m sprint, or `#rally=329B4EC5` for one fixed endless road.

## Folders

| Folder | Contents |
|---|---|
| `src` | game code and styles |
| `public` | files served as they are (flags) |
| `clips` | recorded sounds |
| `store` | pictures of the game |
| `dist` | finished build |
| `study` | notes, read `study/STUDY.md` first |
