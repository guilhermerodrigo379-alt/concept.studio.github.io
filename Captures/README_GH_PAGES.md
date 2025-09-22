# Publicar no GitHub Pages (Vite + React)

## 1) Requisitos
- Conta no GitHub e repositório público
- Node + npm instalados
- Git instalado
- (Opcional) Domínio personalizado

## 2) Prepare o projeto
No `package.json` já adicionei scripts:
```json
{
  "scripts": {
    "dev": "vite",
    "build": "vite build",
    "preview": "vite preview",
    "predeploy": "vite build",
    "deploy": "gh-pages -d dist"
  },
  "devDependencies": {
    "gh-pages": "^6.1.1"
  }
}
```

Também adicionei:
- `404.html` (cópia de `index.html`) para SPA funcionar no Pages
- `index.html` com caminhos **relativos** (sem `/` no começo)
- `vite.config.ts` com a opção `base` controlada por variável de ambiente `BASE_PATH`

## 3) Defina o `base` corretamente
- **Projeto em `seuusuario.github.io` (site do usuário/orga)**: `base` deve ser `'/'` (já está assim por padrão).
- **Projeto em um repositório qualquer (ex: `meu-site`)**: o Pages fica em `https://seuusuario.github.io/meu-site/`.
  - Nesse caso, use `BASE_PATH='/{nome-do-repo}/'` no build/deploy:
    - Windows PowerShell:
      ```powershell
      $env:BASE_PATH='/meu-site/'; npm run deploy
      ```
    - macOS/Linux:
      ```bash
      BASE_PATH='/meu-site/' npm run deploy
      ```

## 4) Subir para o GitHub
```bash
git init
git add .
git commit -m "Publicação inicial"
git branch -M main
git remote add origin https://github.com/SEUUSUARIO/MEU-REPO.git
git push -u origin main
```

## 5) Publicar no Pages (duas opções)

### Opção A — Script `gh-pages` (mais simples)
1. Instale dependências: `npm install`
2. Se seu repositório **não** é `seuusuario.github.io`, rode com `BASE_PATH` (ver passo 3).
3. Deploy:
   ```bash
   npm run deploy
   ```
   Isso cria a branch `gh-pages` com a pasta `dist` e publica.

4. No GitHub: **Settings → Pages → Source → `gh-pages` branch** → Save.

### Opção B — GitHub Actions (automático a cada push)
Crie `.github/workflows/deploy.yml` com:

```yaml
name: Deploy to GitHub Pages
on:
  push:
    branches: [ main ]
permissions:
  contents: read
  pages: write
  id-token: write
concurrency:
  group: "pages"
  cancel-in-progress: true
jobs:
  build:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 20
      - run: npm ci
      - run: echo "BASE_PATH=/$REPO_NAME/" >> $GITHUB_ENV
      - run: npm run build
      - uses: actions/upload-pages-artifact@v3
        with:
          path: ./dist
  deploy:
    needs: build
    runs-on: ubuntu-latest
    environment:
      name: github-pages
      url: ${{ steps.deployment.outputs.page_url }}
    steps:
      - id: deployment
        uses: actions/deploy-pages@v4
```

Depois, em **Settings → Pages**, selecione **GitHub Actions**.

## 6) Atualizar o site
- Faça alterações no código
- `git add . && git commit -m "update" && git push`
- Rode `npm run deploy` novamente (opção A), ou aguarde o Action (opção B).

## Dicas
- Se a página carrega tela branca no GitHub Pages, geralmente é `base` errado ou caminhos absolutos (`/arquivo`) ao invés de relativos (`arquivo`). Corrigi isso no `index.html`.
- Para SPA com rotas, o `404.html` já ajuda a redirecionar para `index.html`.
