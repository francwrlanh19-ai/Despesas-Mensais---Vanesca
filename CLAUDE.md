# Minhas contas: como manter e publicar

- App estático: `index.html` (HTML, CSS e JS num arquivo só), `manifest.webmanifest` e ícones. GitHub Pages a partir da `main`, na raiz. Publicar = commit + push na `main`.
- Dados (documentos por caminho):
  - `meses/AAAA-MM`: `{ renda (número ou null), guardado, contas: [{ id, data (AAAA-MM-DD ou ""), desc, cat, forma, valor, obs, pago }], atualizadoEm }`.
  - `config/categorias`: `{ lista: [nomes] }`.
  - Backup: `{ app: "despesas-mensais", versao: 1, exportadoEm, dados: { caminho: documento } }`. Mudanças de formato precisam continuar lendo backups antigos.
- Guardar: localStorage `despesas-mensais:v1` (só neste celular). Não mudar o nome dessa chave.
- Compartilhado: mesmo esquema do app Fatura a dois. `dados.json` na branch `dados`, cifrado no navegador (AES-GCM 256, PBKDF2-SHA256 100 mil iterações, senha do link `#k=`). Sem chave do GitHub o celular só vê; com chave fine-grained (Contents: Read and write, só este repositório) edita. No celular: `despesas-mensais:compartilhar`, `:compartilhado`, `:compartilhado:pendentes`.
  - O link nasce no próprio app (Ajustes → Compartilhamento). Não subir dados reais por fora, nem cifrados; não editar a branch `dados` à mão.
- Nunca commitar planilha, backup, senha do link nem chave do GitHub.
- Antes de publicar: `NODE_PATH=$(npm root -g) node testes/teste.js` (Playwright a 390 px, dados inventados, GitHub simulado). Tem que terminar em "TUDO CERTO".
- Textos em português do Brasil, simples, falando com quem usa.
