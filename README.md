# Portico

Portico turns a package name into a development port. The same name gives the same port on every machine, so a team running many microfrontends doesn't have to keep a list of who uses which one.

```bash
$ npx portico --name my-app
4593
```

Requires Node.js 22.12 or later. The package is ESM only, but `require("portico")` works too.

## Usage

Install it in each app:

```bash
npm install --save-dev portico
```

Then use it in the app's dev script. With no arguments it reads the name from `./package.json`:

```json
{
  "scripts": {
    "dev": "vite --port $(portico)"
  }
}
```

`$(...)` needs a POSIX shell. If anyone on the team uses Windows `cmd`, call Portico from the dev server's config instead:

```js
// vite.config.js
import { getPackageName, getPort } from 'portico';

export default {
  server: { port: getPort(await getPackageName()), strictPort: true },
};
```

## Collisions

Portico hashes each name into a range of 1997 ports, 3001 to 4997. Two names can land on the same port, and it happens sooner than you might expect (the [birthday problem](https://en.wikipedia.org/wiki/Birthday_problem)). This is the chance of at least one clash, assuming a uniformly random hash:

| Packages | `--range 997` | `--range 1997` (default) | `--range 5000` |
| -------: | ------------: | -----------------------: | -------------: |
|       10 |          4.4% |                     2.2% |           0.9% |
|       20 |         17.5% |                     9.1% |           3.7% |
|       30 |         35.6% |                    19.7% |           8.3% |
|       50 |         71.3% |                    46.1% |          21.8% |
|      100 |         99.4% |                    92.0% |          63.1% |

A larger range lowers the odds. Switching to another hash function won't reliably beat them.

If you have an [import map](https://developer.mozilla.org/en-US/docs/Web/HTML/Element/script/type/importmap) listing your apps, check it for clashes. It can be a file or a URL, and only the keys of `imports` are used:

```bash
portico analyze --import-map ./import-map.json
```

If two apps clash, give one of them a different `--base`, or set a larger `--range` for all of them. Changing the range changes everyone's ports.

### Ports browsers block

Browsers refuse to open [certain ports](https://fetch.spec.whatwg.org/#port-blocking), and three are in the default range: 3659, 4045 and 4190. About 1 name in 670 lands on one of them. If yours does, set a different `--base` for that app.

## CLI

`portico` prints a port. These options also have environment variables, which is handy for setting a base or range once for a whole repo:

| Option                | Environment variable | Default |                           |
| --------------------- | -------------------- | ------- | ------------------------- |
| `-b, --base <port>`   | `PORTICO_BASE_PORT`  | `3001`  | First port in the range   |
| `-r, --range <range>` | `PORTICO_RANGE`      | `1997`  | Number of ports, to 10000 |
| `--hash <type>`       | `PORTICO_HASH`       | `twin`  | `sdbm`, `twin`, `double`  |
| `--reducer <type>`    | `PORTICO_REDUCER`    | `knuth` | `modulo`, `knuth`, `lcg`  |

It also accepts:

| Option                 |                                                    |
| ---------------------- | -------------------------------------------------- |
| `-n, --name <name>`    | Use this name instead of reading `package.json`    |
| `-p, --package <path>` | Path to `package.json`                             |
| `--verbose`            | Print the details to stderr, and no port to stdout |

`portico analyze` summarizes the collisions in an import map, or lists every port with `--output csv` or `--output json`. `portico benchmark` counts collisions in an import map for each hash and reducer. Run either with `--help` for its options.

## API

```js
import { getPackageName, getPort } from 'portico';

getPort('my-app'); // 4593
getPort('my-app', 5000, 100); // 5099

await getPackageName(); // name from ./package.json
```

- `getPort(name, basePort?, range?, hash?, reducer?)` returns the port for one name.
- `getPackageName(packageJsonPath?)` reads the name from a `package.json`.
- `parseImportMap(source)` loads an import map from a file or URL.
- `analyzeImportMap(importMap, basePort?, range?, hash?, reducer?)` returns `entries` (name to port) and `ports` (port to names).
- `HASH` and `REDUCERS` hold the functions behind the `--hash` and `--reducer` names.

## Choosing a hash

Keep the default. `twin` with `knuth` does about as well as SHA-256 on typical package names, and better on numbered ones like `app-1`, `app-2`. Avoid `lcg` with `sdbm` or `twin`: on numbered names in the default range, it collides about 16 times as often as a random hash. Changing either option changes everyone's ports.

`portico benchmark` often shows some other combination winning on your import map. Differences of a few collisions are mostly luck and won't hold as you add packages, so it isn't worth tuning the hash to your current list.

## Contributing

```bash
npm install
npm test
npm run lint
npm run typecheck
npm run build
```

Commit messages follow the [Angular convention](https://github.com/angular/angular/blob/main/contributing-docs/commit-message-guidelines.md), which semantic-release uses to pick the next version.

## License

[MIT](LICENSE)
