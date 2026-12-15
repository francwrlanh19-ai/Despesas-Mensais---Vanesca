// Testa o app a 390 px com dados inventados; a API do GitHub é simulada aqui dentro.
// Rodar da raiz do repositório:  NODE_PATH=$(npm root -g) node testes/teste.js
const { chromium } = require('playwright');
const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');

const PORTA = 8766, BASE = `http://localhost:${PORTA}/`;
const SITE = path.resolve(__dirname, '..');
const DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'contas-teste-'));
const TOK_BOM = 'github_pat_TESTE_BOM_' + 'x'.repeat(30);
const TOK_RUIM = 'github_pat_TESTE_RUIM_' + 'y'.repeat(30);
const REPO = '/repos/francwrlanh19-ai/Despesas-Mensais---Vanesca';

let falhas = 0;
const ok = (cond, msg) => { console.log((cond ? 'ok   ' : 'FALHA') + ' - ' + msg); if (!cond) falhas++; };

// backup inventado
const backup = { app: 'despesas-mensais', versao: 1, exportadoEm: '2026-11-01T10:00:00Z', dados: {
  'meses/2026-10': { renda: 4000, guardado: 100, contas: [
    { id: 'a1', data: '2026-10-05', desc: 'Aluguel Faz de Conta', cat: 'Casa', forma: 'Pix', valor: 1200, obs: '', pago: true },
    { id: 'a2', data: '2026-10-31', desc: 'Mercadinho Inventado', cat: 'Supermercado', forma: 'Crédito', valor: 350.5, obs: 'aprox.', pago: false } ] },
  'config/categorias': { lista: ['Casa', 'Supermercado', 'Outros'] } } };
fs.writeFileSync(DIR + '/minhas-contas-backup-teste.json', JSON.stringify(backup));

// GitHub simulado
// arquivos da branch "dados": { nome: { texto, sha } }
const R = { arq: {}, ramo: false, puts: 0 };
const novoSha = () => crypto.randomBytes(20).toString('hex');
const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Authorization, Content-Type, Accept', 'Access-Control-Allow-Methods': 'GET, PUT, POST, OPTIONS' };
const json = (route, status, obj) => route.fulfill({ status, headers: { ...CORS, 'Content-Type': 'application/json' }, body: JSON.stringify(obj) });
async function api(route) {
  const req = route.request(), url = new URL(req.url()), m = req.method(), p = url.pathname;
  if (m === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS });
  const tok = (req.headers()['authorization'] || '').replace(/^Bearer /, '');
  if (tok && tok !== TOK_BOM) return json(route, 401, { message: 'Bad credentials' });
  const mc = /\/contents\/([a-z0-9.-]+\.json)$/.exec(p);
  if (mc && p.startsWith(REPO) && m === 'GET') {
    const a = R.arq[mc[1]];
    if (!R.ramo || !a) return json(route, 404, { message: 'Not Found' });
    return json(route, 200, { sha: a.sha, encoding: 'base64', content: Buffer.from(a.texto).toString('base64') });
  }
  if (mc && p.startsWith(REPO) && m === 'PUT') {
    if (!tok) return json(route, 401, { message: 'Requires authentication' });
    const body = JSON.parse(req.postData()), a = R.arq[mc[1]];
    if (!R.ramo) return json(route, 404, { message: 'Branch dados not found' });
    if (a && body.sha !== a.sha) return json(route, 409, { message: 'does not match' });
    if (!a && body.sha) return json(route, 409, { message: 'does not match' });
    R.arq[mc[1]] = { texto: Buffer.from(body.content, 'base64').toString('utf8'), sha: novoSha() }; R.puts++;
    return json(route, 200, { content: { sha: R.arq[mc[1]].sha } });
  }
  if (p === REPO + '/git/ref/heads/main') return json(route, 200, { object: { sha: novoSha() } });
  if (p === REPO + '/git/refs' && m === 'POST') { R.ramo = true; return json(route, 201, {}); }
  return json(route, 404, { message: 'simulação: ' + m + ' ' + p });
}
function trancarNode(dados, senha) {
  const sal = crypto.randomBytes(16), iv = crypto.randomBytes(12);
  const chave = crypto.pbkdf2Sync(senha, sal, 100000, 32, 'sha256');
  const c = crypto.createCipheriv('aes-256-gcm', chave, iv);
  const cif = Buffer.concat([c.update(JSON.stringify({ app: 'despesas-mensais', versao: 1, dados }), 'utf8'), c.final(), c.getAuthTag()]);
  return JSON.stringify({ app: 'despesas-mensais', formato: 1, atualizadoEm: new Date().toISOString(), compactado: 'nenhum', kdf: { nome: 'PBKDF2-SHA256', iteracoes: 100000, sal: sal.toString('base64') }, iv: iv.toString('base64'), cifrado: cif.toString('base64') });
}
function abrirRemoto(senha, nome) {
  const arq = JSON.parse(R.arq[nome].texto);
  const chave = crypto.pbkdf2Sync(senha, Buffer.from(arq.kdf.sal, 'base64'), arq.kdf.iteracoes, 32, 'sha256');
  const cif = Buffer.from(arq.cifrado, 'base64'), iv = Buffer.from(arq.iv, 'base64');
  const d = crypto.createDecipheriv('aes-256-gcm', chave, iv); d.setAuthTag(cif.subarray(cif.length - 16));
  return JSON.parse(Buffer.concat([d.update(cif.subarray(0, cif.length - 16)), d.final()]).toString('utf8'));
}

(async () => {
  const srv = spawn('python3', ['-m', 'http.server', String(PORTA)], { cwd: SITE, stdio: 'ignore' });
  await new Promise((r) => setTimeout(r, 800));
  const browser = await chromium.launch();
  const erros = [];
  async function novo() {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
    await ctx.route('https://api.github.com/**', api);
    await ctx.route('https://raw.githubusercontent.com/**', (r) => r.fulfill({ status: 404, headers: CORS, body: '' }));
    await ctx.route('https://fonts.googleapis.com/**', (r) => r.fulfill({ status: 200, body: '' }));
    await ctx.route('https://fonts.gstatic.com/**', (r) => r.fulfill({ status: 200, body: '' }));
    const page = await ctx.newPage();
    page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) erros.push(m.text()); });
    page.on('pageerror', (e) => erros.push(String(e)));
    return { ctx, page };
  }
  const shot = (page, n) => page.screenshot({ path: `${DIR}/${n}.png`, fullPage: true });

  // ----- modo local -----
  const { ctx, page } = await novo();
  await page.clock.setFixedTime(new Date('2026-11-15T12:00:00-03:00'));
  await page.goto(BASE);
  await page.waitForSelector('text=Nenhuma conta em Novembro 2026');
  await shot(page, '01-vazio');
  await page.setInputFiles('#inp-backup', DIR + '/minhas-contas-backup-teste.json');
  await page.click('text=Restaurar >> nth=-1');
  await page.waitForSelector('text=Aluguel Faz de Conta');
  ok(await page.isVisible('text=Outubro 2026'), 'restaurar mostra o mês com contas (outubro)');
  ok(await page.isVisible('text=R$ 1.550,50'), 'total de outubro');
  // vai para novembro e copia
  await page.click('[aria-label="Próximo mês"]');
  await page.click('text=Trazer contas de Outubro 2026');
  await page.waitForSelector('#form-copia');
  ok((await page.textContent('#btn-copiar')).includes('Copiar 2 contas'), 'lista para copiar começa com todas marcadas');
  await page.click('text=Desmarcar todas');
  ok(await page.isDisabled('#btn-copiar'), 'sem nenhuma marcada não copia');
  await page.click('label.ci-info:has-text("Aluguel Faz de Conta")');
  ok((await page.textContent('#btn-copiar')).includes('Copiar 1 conta'), 'tocar no nome marca a conta');
  await shot(page, '02a-copiar');
  await page.click('#btn-copiar');
  await page.waitForSelector('.ct-desc:has-text("Aluguel Faz de Conta")');
  ok(!(await page.isVisible('.ct-desc:has-text("Mercadinho Inventado")')), 'só a conta marcada foi copiada');
  // trazer a outra depois, com valor acertado
  await page.click('text=+ Trazer contas de Outubro 2026');
  ok((await page.textContent('#btn-copiar')).includes('Copiar 1 conta'), 'a que já está no mês vem desmarcada');
  await page.fill('.copia-item:has-text("Mercadinho") .inp-copia', '350,50');
  await page.click('#btn-copiar');
  await page.waitForSelector('.ct-desc:has-text("Mercadinho Inventado")');
  // botão voltar fecha a folha e não sai do app
  await page.click('#fab');
  await page.waitForSelector('#form-conta');
  await page.goBack();
  await page.waitForSelector('#form-conta', { state: 'detached' });
  ok(page.url().startsWith('http://localhost') && await page.isVisible('text=Minhas contas'), 'voltar fecha a conta aberta e continua no app');
  await page.click('.tab[data-aba="resumo"]');
  await page.goBack();
  await page.waitForSelector('.ct-desc:has-text("Aluguel Faz de Conta")');
  ok(await page.isVisible('.tab[data-aba="contas"][aria-pressed="true"]'), 'voltar no Resumo leva para Contas');
  // cancelar também não deixa entrada sobrando no histórico
  await page.click('[aria-label="Editar Aluguel Faz de Conta"]');
  await page.click('text=Cancelar');
  await page.waitForSelector('#form-conta', { state: 'detached' });
  ok(!(await page.evaluate(() => history.state && history.state.folha)), 'cancelar limpa o histórico');
  ok(await page.isVisible('text=venceu 05/11'), 'conta copiada com dia novo e aviso de vencida');
  ok(await page.isVisible('text=dia 30/11'), 'dia 31 vira 30 em novembro');
  // nova conta
  await page.click('#fab');
  await page.fill('#f-desc', 'Farmácia Imaginária');
  await page.fill('#f-valor', '1.234,56');
  await page.fill('#f-data', '2026-11-20');
  await page.selectOption('#f-cat', '__nova');
  await page.fill('#f-novacat', 'Saúde');
  await page.click('#f-formas >> text=Débito');
  await shot(page, '02-form');
  await page.click('#form-conta button[type=submit]');
  await page.waitForSelector('.ct-desc:has-text("Farmácia Imaginária")', { timeout: 5000 }).catch(async () => { await shot(page, 'erro-form'); console.log('erro form:', await page.textContent('#f-erro').catch(() => '?')); });
  ok(await page.isVisible('text=R$ 1.234,56'), 'valor com milhar lido certo');
  // marcar paga
  await page.click('[aria-label="Marcar como paga: Farmácia Imaginária"]');
  await page.waitForSelector('[aria-label="Desmarcar como paga: Farmácia Imaginária"]');
  ok(true, 'marcar como paga');
  // editar
  await page.click('[aria-label="Editar Aluguel Faz de Conta"]');
  await page.fill('#f-valor', '1300');
  await page.click('#form-conta button[type=submit]');
  await page.waitForSelector('text=R$ 1.300,00');
  ok(true, 'editar valor');
  // apagar e desfazer
  await page.click('[aria-label="Editar Mercadinho Inventado"]');
  await page.click('button:has-text("Apagar")');
  await page.waitForSelector('.ct-desc:has-text("Mercadinho Inventado")', { state: 'detached', timeout: 3000 }).catch(() => {});
  ok(!(await page.isVisible('.ct-desc:has-text("Mercadinho Inventado")')), 'apagar');
  await page.click('#aviso-baixo >> text=Desfazer');
  await page.waitForSelector('.ct-desc:has-text("Mercadinho Inventado")');
  ok(true, 'desfazer apagar');
  // renda
  await page.click('#det-renda summary');
  await page.fill('#inp-renda', '5000');
  await page.fill('#inp-guardado', '200');
  await page.click('#form-renda button');
  await page.waitForSelector('text=R$ 5.000,00');
  // total = 1300 + 350.5 + 1234.56 = 2885.06 ; sobra = 5000 - 2885.06 - 200 = 1914.94
  ok(await page.isVisible('text=R$ 2.885,06'), 'total de novembro');
  ok(await page.isVisible('text=R$ 1.914,94'), 'sobra depois de guardar');
  await shot(page, '03-contas');
  await page.reload();
  await page.waitForSelector('.ct-desc:has-text("Farmácia Imaginária")');
  ok(await page.isVisible('text=R$ 1.914,94'), 'recarregar não perde nada');
  await page.click('.tab[data-aba="resumo"]');
  await page.waitForSelector('text=Por categoria');
  await shot(page, '04-resumo');
  ok(await page.isVisible('.hbar:has-text("Saúde")'), 'resumo por categoria');

  // ----- compartilhamento -----
  await page.click('.tab[data-aba="ajustes"]');
  // o caderno "Vanesca e Denilson" (no app real é o dados.json, que já existe) — aqui ele é criado por um celular antigo
  R.ramo = true;
  const senhaCasa = 'SenhaDaCasaInventada123';
  R.arq['dados.json'] = { texto: trancarNode({ 'meses/2026-11': { renda: null, guardado: 0, contas: [{ id: 'z1', data: '2026-11-10', desc: 'Luz Inventada', cat: 'Casa', forma: 'Pix', valor: 200, obs: '', pago: false }] } }, senhaCasa), sha: novoSha() };
  await page.fill('#inp-cad-nome', 'Lan');
  await page.fill('#inp-cad-chave', TOK_RUIM);
  await page.click('#form-cad button[type=submit]');
  await page.waitForSelector('text=O GitHub não aceitou essa chave');
  ok(await page.inputValue('#inp-cad-nome') === 'Lan', 'chave errada recusada, e o nome digitado continua lá');
  await page.fill('#inp-cad-chave', TOK_BOM);
  await page.click('#form-cad button[type=submit]');
  await page.waitForSelector('text=Link criado!');
  await page.waitForSelector('text=Tudo salvo.');
  const lista1 = JSON.parse(await page.evaluate(() => localStorage.getItem('despesas-mensais:cadernos')));
  const cadLan = lista1.lista.find((c) => c.f === lista1.ativo), senha = cadLan.k, ARQ_LAN = 'caderno-' + cadLan.f + '.json';
  ok(cadLan.nome === 'Lan' && cadLan.f !== 'dados' && !!R.arq[ARQ_LAN], 'caderno novo vai para um arquivo próprio (' + ARQ_LAN + ')');
  ok(abrirRemoto(senhaCasa, 'dados.json').dados['meses/2026-11'].contas.length === 1, 'o caderno da casa (dados.json) não foi mexido');
  let rem = abrirRemoto(senha, ARQ_LAN);
  ok(rem.dados['meses/2026-11'].contas.length === 3 && rem.dados['config/caderno'].nome === 'Lan', 'subiu cifrado e abre com a senha do link');
  ok(!R.arq[ARQ_LAN].texto.includes('Farmácia'), 'no GitHub não aparece texto aberto');
  ok(await page.textContent('#titulo') === 'Contas: Lan', 'o nome do caderno aparece no topo');
  const linkLan = await page.evaluate(() => { const L = JSON.parse(localStorage.getItem('despesas-mensais:cadernos')); const c = L.lista.find((x) => x.f === L.ativo); return '#k=' + c.k + '&f=' + c.f; });
  await shot(page, '05-compartilhado');

  // segundo celular: só o link
  const b = await novo();
  await b.page.clock.setFixedTime(new Date('2026-11-15T12:00:00-03:00'));
  await b.page.goto(BASE + linkLan);
  await b.page.waitForSelector('.ct-desc:has-text("Farmácia Imaginária")');
  ok(await b.page.isVisible('text=Você está só vendo'), 'só com o link: só vê');
  ok(await b.page.isHidden('#fab'), 'só com o link: sem botão de nova conta');
  ok(!(await b.page.url()).includes('#k='), 'senha sai da barra de endereço');
  // cola a chave
  await b.page.click('.tab[data-aba="ajustes"]');
  await b.page.fill('#inp-chave', TOK_BOM);
  await b.page.click('text=Editar neste celular');
  await b.page.waitForSelector('text=Pronto: este celular agora pode anotar');
  await b.page.click('.tab[data-aba="contas"]');
  await b.page.click('#fab');
  await b.page.fill('#f-desc', 'Gás de Mentira');
  await b.page.fill('#f-valor', '120');
  await b.page.click('text=Adicionar conta');
  await b.page.waitForSelector('text=Tudo salvo.', { timeout: 15000 });
  rem = abrirRemoto(senha, ARQ_LAN);
  ok(rem.dados['meses/2026-11'].contas.some((c) => c.desc === 'Gás de Mentira'), 'celular com chave grava no GitHub, no arquivo do caderno');
  await shot(b.page, '06-segundo');
  // primeiro celular recebe
  await page.click('.tab[data-aba="contas"]');
  await page.click('#nuvem-status').catch(() => {});
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await page.reload();
  await page.waitForSelector('.ct-desc:has-text("Gás de Mentira")', { timeout: 15000 });
  ok(true, 'o outro celular vê a conta nova');

  // celular antigo da sogra: guardava o link no formato de antes e continua abrindo o caderno da casa
  const c3 = await novo();
  await c3.page.clock.setFixedTime(new Date('2026-11-15T12:00:00-03:00'));
  await c3.page.addInitScript(([k]) => { if (!sessionStorage.getItem('ja')) { sessionStorage.setItem('ja', '1'); localStorage.setItem('despesas-mensais:compartilhar', JSON.stringify({ k, t: '' })); } }, [senhaCasa]);
  await c3.page.goto(BASE);
  await c3.page.waitForSelector('.ct-desc:has-text("Luz Inventada")');
  ok(await c3.page.isVisible('text=Você está só vendo'), 'formato antigo do link: abre o caderno da casa (dados.json)');
  // ela abre também o caderno do Lan pelo link: os dois ficam no seletor
  await c3.page.goto(BASE + linkLan); await c3.page.reload();
  await c3.page.waitForSelector('.ct-desc:has-text("Gás de Mentira")');
  ok(await c3.page.isVisible('#sel-caderno'), 'com dois cadernos no celular aparece o seletor');
  await c3.page.selectOption('#sel-caderno', 'dados');
  await c3.page.waitForSelector('.ct-desc:has-text("Luz Inventada")');
  ok(!(await c3.page.isVisible('.ct-desc:has-text("Gás de Mentira")')), 'trocar de caderno mostra só as contas dele');

  // a parte do cartão entra sozinha nas contas (lida do Fatura a dois neste mesmo celular)
  const fatura = {
    'config/pessoas': { dona: 'ela', lista: [{ id: 'ele', nome: 'Lan' }, { id: 'ela', nome: 'Noiva' }, { id: 'p-vera', nome: 'Vera' }] },
    'config/cartoes': { lista: [{ id: 'cartao-da-mae', nome: 'Cartão da mãe', dona: 'p-vera', diaVenc: 10 }] },
    'faturas/2026-11-11': { vencimento: '2026-11-11', linhas: [
      { i: 0, data: '2026-10-20', desc: 'Uber Inventado', valor: 30, tipo: 'compra', dono: 'ele' },
      { i: 1, data: '2026-10-21', desc: 'Jantar Inventado', valor: 100, tipo: 'compra', dono: 'dividir', divisao: ['ele', 'ela'], partes: { ele: 70, ela: 30 } },
      { i: 2, data: '2026-10-22', desc: 'Pagamento recebido', valor: -50, tipo: 'pagamento', pagoPor: 'ele' } ] },
    'faturas/cartao-da-mae~2026-11': { cartao: 'cartao-da-mae', vencimento: '2026-11-10', linhas: [
      { i: 0, data: '2026-11-02', desc: 'Camisa Inventada', valor: 80, tipo: 'compra', dono: 'ela' } ] } };
  await page.evaluate((f) => localStorage.setItem('fatura-a-dois:v1', JSON.stringify(f)), fatura);
  await page.reload();
  await page.waitForSelector('#convite-cartao');
  ok(/Lan/.test(await page.textContent('#convite-cartao')), 'cartão: com o Fatura a dois no celular, a tela de contas pergunta quem você é');
  await page.click('#convite-cartao [data-p="ele"]');
  await page.waitForSelector('#convite-cartao', { state: 'detached' });
  await page.waitForSelector('.ct-desc:has-text("Nubank: sua parte")');
  const linhaNu = await page.textContent('.conta:has-text("Nubank: sua parte")');
  ok(/R\$\s?100,00/.test(linhaNu) && /devolveu R\$\s?50,00, falta R\$\s?50,00/.test(linhaNu) && /do Fatura a dois/.test(linhaNu), 'cartão: a parte do Lan (30 + 70 do jantar) aparece, com o que já devolveu');
  ok(!(await page.isVisible('.ct-desc:has-text("Cartão da mãe")')), 'cartão: só aparece o cartão em que ele tem parte');
  await page.click('[aria-label="Marcar como paga: Nubank: sua parte"]');
  await page.waitForSelector('[aria-label="Desmarcar como paga: Nubank: sua parte"]');
  ok(true, 'cartão: dá para marcar a parte do cartão como paga');
  await shot(page, '07-cartao');
  rem = abrirRemoto(senha, ARQ_LAN);
  await page.waitForSelector('text=Tudo salvo.', { timeout: 15000 });
  rem = abrirRemoto(senha, ARQ_LAN);
  ok(rem.dados['config/caderno'].pessoaFatura === 'ele' && rem.dados['meses/2026-11'].cartaoPago['cartao:2026-11-11'] === true, 'cartão: a escolha e o "paga" vão para o GitHub; os valores do cartão não');
  ok(!JSON.stringify(rem.dados).includes('Uber Inventado'), 'cartão: as compras do cartão não são copiadas para as contas');
  // a dona do cartão vê a fatura inteira e quem deve
  await page.click('.tab[data-aba="ajustes"]');
  await page.click('#det-caderno summary');
  await page.selectOption('#sel-pessoa-fatura', 'p-vera');
  await page.click('.tab[data-aba="contas"]');
  await page.waitForSelector('.ct-desc:has-text("Fatura Cartão da mãe")');
  ok(/R\$\s?80,00/.test(await page.textContent('.conta:has-text("Fatura Cartão da mãe")')) && /a receber: Noiva R\$\s?80,00/.test(await page.textContent('.conta:has-text("Fatura Cartão da mãe")')), 'cartão: a dona vê a fatura inteira e quanto cada um deve');

  ok(erros.length === 0, 'sem erros no console' + (erros.length ? ': ' + erros.join(' | ') : ''));
  await browser.close(); srv.kill();
  console.log('prints em ' + DIR);
  console.log(falhas ? `${falhas} FALHA(S)` : 'TUDO CERTO');
  process.exit(falhas ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
