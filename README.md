# Super Mario Web

Play the game: [chadsebranek.com/projects/super-mario](https://chadsebranek.com/projects/super-mario/)

Requires Node 20.19+ (or 22.12+).

## Run locally

```bash
npm install
npm run dev
```

Opens at `http://localhost:5173`.

## Deploy

1. Clone the repo on the server:

```bash
git clone https://github.com/csebranek/SuperMarioWeb.git
cd SuperMarioWeb
```

2. Run the deploy script:

```bash
./scripts/deploy.sh
```

This pulls the latest code, builds, and copies `dist/` to `/var/www/html/projects/super-mario`. To deploy somewhere else, pass the directory:

```bash
./scripts/deploy.sh /path/to/dir
```
