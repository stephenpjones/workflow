# Setup — copy/paste

## 1. Initialise the repo

From the project root (the folder that contains `Workflow.html`):

```bash
git init
git branch -M main

cp handoff/.gitignore.template .gitignore
# then optionally edit .gitignore — uncomment `uploads/*.csv` if you don't want
# to commit lab data.

git add .
git commit -m "Initial commit: Workflow prototype"
```

## 2. Push to a remote

```bash
# create an empty repo on GitHub/GitLab/etc, then:
git remote add origin git@github.com:<you>/workflow.git
git push -u origin main
```

## 3. Run locally

Pick any static server. The app needs `http://`, not `file://`, because it fetches CSV seeds.

```bash
# Python (no install)
python3 -m http.server 5173

# Node (no install needed if you have npx)
npx serve -l 5173 .

# Or http-server
npx http-server -p 5173 .
```

Open <http://localhost:5173/Workflow.html>.

## 4. (Optional) one-line npm script

If you want `npm start`:

```bash
npm init -y
npm pkg set scripts.start="npx serve -l 5173 ."
npm start
```

## 5. Editor setup

No tooling is required. If you want JSX syntax highlighting in VS Code, add:

```jsonc
// .vscode/settings.json
{
  "files.associations": { "*.jsx": "javascriptreact" }
}
```

Add `.vscode/` to `.gitignore` (already in the template) if you want this local-only.
