# Minhas contas: como manter e publicar

- App estático: `index.html` (HTML, CSS e JS num arquivo só), `manifest.webmanifest` e ícones. GitHub Pages a partir da `main`, na raiz. Publicar = commit + push na `main`.
- Dados (documentos por caminho):
  - `meses/AAAA-MM`: `{ renda (número ou null), guardado, contas: [{ id, data (AAAA-MM-DD ou ""), desc, cat, forma, valor, obs, pago }], atualizadoEm }`.
  - `config/categorias`: `{ lista: [nomes] }`.
  - `config/caderno`: `{ nome, pessoaFatura }` (nome do caderno e quem a pessoa é no Fatura a dois).
  - `meses/AAAA-MM.cartaoPago`: `{ "cartao:<id da fatura>": true/false }`, só o "já paguei" das contas que vêm do cartão.
  - Backup: `{ app: "despesas-mensais", versao: 1, exportadoEm, dados: { caminho: documento } }`. Mudanças de formato precisam continuar lendo backups antigos.
- Guardar: localStorage `despesas-mensais:v1` (só neste celular). Não mudar o nome dessa chave.
- Cadernos (desde 14/12/2026): cada pessoa tem o seu caderno de contas, com link e arquivo próprios na branch `dados`.
  - O primeiro (contas da casa da sogra) é `dados.json`, link `#k=<senha>`. Os outros são `caderno-<id>.json`, link `#k=<senha>&f=<id>`.
  - No celular: `despesas-mensais:cadernos` = `{ ativo, lista: [{ f, nome, k, t }] }`; a cópia de cada um em `despesas-mensais:compartilhado` (f = dados) ou `despesas-mensais:caderno:<f>`, e as pendências em `…:pendentes`. O formato antigo (`despesas-mensais:compartilhar` = `{k, t}`) é lido como o caderno `dados`.
  - Criar caderno (Ajustes → Compartilhamento → Cadernos de contas) sempre cria um arquivo novo; nunca sobrescreve outro caderno.
- Contas do cartão: o app lê o Fatura a dois guardado neste mesmo navegador (`fatura-a-dois:v1`, ou `fatura-a-dois:compartilhado` quando há `fatura-a-dois:compartilhar`), porque os dois apps estão no mesmo endereço. Para a pessoa escolhida em `pessoaFatura`, cada fatura vira uma conta no mês do vencimento (`contasDoCartao`): a parte dela, ou a fatura inteira com "a receber" se ela é a dona do cartão. Essas contas não são gravadas, só o `cartaoPago`.
- Compartilhado: mesmo esquema do app Fatura a dois. `dados.json` na branch `dados`, cifrado no navegador (AES-GCM 256, PBKDF2-SHA256 100 mil iterações, senha do link `#k=`). Sem chave do GitHub o celular só vê; com chave fine-grained (Contents: Read and write, só este repositório) edita. No celular: `despesas-mensais:compartilhar`, `:compartilhado`, `:compartilhado:pendentes`.
  - O link nasce no próprio app (Ajustes → Compartilhamento). Não subir dados reais por fora, nem cifrados; não editar a branch `dados` à mão.
- Nunca commitar planilha, backup, senha do link nem chave do GitHub.
- Antes de publicar: `NODE_PATH=$(npm root -g) node testes/teste.js` (Playwright a 390 px, dados inventados, GitHub simulado). Tem que terminar em "TUDO CERTO".
- Textos em português do Brasil, simples, falando com quem usa.
