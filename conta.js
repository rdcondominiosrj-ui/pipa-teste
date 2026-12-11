/* =====================================================================
   BRINCADEIRAS DE RUA — conta.js (AMBIENTE DE TESTES)
   Login por link de e-mail + mês/ano de nascimento + leitura da conta.

   Segurança:
   - Usa SOMENTE a chave PUBLICÁVEL (sb_publishable_…). Ela é pública por
     natureza; o que cada um pode ver é decidido pelo RLS do banco.
   - Nunca usar aqui chave secreta (sb_secret_…) nem service_role.
   - Só LÊ dados e chama funções liberadas ao jogador (definir_nascimento,
     motivo_bloqueio_compra). Não existe loja nem compra nesta página.
   - Dados do banco são mostrados com textContent (nunca innerHTML).
   ===================================================================== */
(function () {
  'use strict';

  var SUPABASE_URL = 'https://trfzpkbrxgeoiqbzvlpr.supabase.co';           // projeto brincadeiras-de-rua-teste
  var SUPABASE_KEY = 'sb_publishable_wP9hE1LdgrfwbQQBjt9XAw_dIywbgxp';      // chave PUBLICÁVEL
  var VOLTA_URL    = 'https://rdcondominiosrj-ui.github.io/pipa-teste/conta.html';
  var IDADE_MINIMA = 12;
  var CHAVE_NASC   = 'bdr_nascimento_pendente';   // mês/ano escolhidos antes do e-mail (só neste aparelho)

  // Trava contra erro humano: se alguém colar uma chave secreta aqui, a página não funciona.
  if (!/^sb_publishable_/.test(SUPABASE_KEY) || /service_role|sb_secret_/.test(SUPABASE_KEY)) {
    throw new Error('Chave inválida: esta página só aceita a chave publicável.');
  }

  var $ = function (id) { return document.getElementById(id); };
  var telas = ['telaCarregando', 'telaIdade', 'telaEmail', 'telaEnviado', 'telaConfirmaNasc', 'telaConta', 'telaErro'];

  function mostrar(id) {
    telas.forEach(function (t) { var el = $(t); if (el) el.hidden = (t !== id); });
    window.scrollTo(0, 0);
  }
  function aviso(id, texto) { var el = $(id); el.textContent = texto || ''; el.hidden = !texto; }
  function ocupado(botao, sim) { botao.disabled = !!sim; botao.setAttribute('aria-busy', sim ? 'true' : 'false'); }

  // ------------------------------------------------------------------ idade
  // Mesmo cálculo do banco: conta pelo ÚLTIMO dia do mês (o mais conservador).
  function idade(ano, mes, hoje) {
    hoje = hoje || new Date();
    var ultimo = new Date(ano, mes, 0);                // dia 0 do mês seguinte = último dia do mês
    var anos = hoje.getFullYear() - ultimo.getFullYear();
    if (hoje.getMonth() < ultimo.getMonth() ||
        (hoje.getMonth() === ultimo.getMonth() && hoje.getDate() < ultimo.getDate())) anos--;
    return anos;
  }
  var MESES = ['janeiro','fevereiro','março','abril','maio','junho','julho','agosto','setembro','outubro','novembro','dezembro'];

  function preencherSeletores(selMes, selAno) {
    var y = new Date().getFullYear(), i, o;
    for (i = 1; i <= 12; i++) { o = document.createElement('option'); o.value = String(i); o.textContent = MESES[i - 1]; selMes.appendChild(o); }
    for (i = y; i >= y - 100; i--) { o = document.createElement('option'); o.value = String(i); o.textContent = String(i); selAno.appendChild(o); }
  }
  function lerPendente() {
    try { var v = JSON.parse(localStorage.getItem(CHAVE_NASC) || 'null');
          if (v && v.ano >= 1900 && v.mes >= 1 && v.mes <= 12) return v; } catch (e) {}
    return null;
  }
  function gravarPendente(v) { try { localStorage.setItem(CHAVE_NASC, JSON.stringify(v)); } catch (e) {} }
  function apagarPendente()  { try { localStorage.removeItem(CHAVE_NASC); } catch (e) {} }

  // ------------------------------------------------------------------ Supabase
  if (!window.supabase || typeof window.supabase.createClient !== 'function') {
    mostrar('telaErro'); aviso('erroGeral', 'Não foi possível carregar o sistema de contas. Verifique a internet e recarregue a página.');
    return;
  }
  var sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY, {
    auth: { flowType: 'implicit', persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
  });

  function traduzirErro(err) {
    var m = String((err && (err.message || err.msg)) || err || '');
    var c = String((err && (err.code || err.error_code)) || '');
    if (/not authorized/i.test(m) || c === 'email_address_not_authorized')
      return 'Nesta fase de testes, só e-mails da equipe do projeto recebem o link de acesso.';
    if (/rate limit|too many|seconds/i.test(m) || c.indexOf('rate_limit') >= 0 || (err && err.status === 429))
      return 'Muitos pedidos em pouco tempo. Espere alguns minutos e tente de novo.';
    if (/invalid.*email|email.*invalid/i.test(m)) return 'Confira o e-mail digitado.';
    if (/pelo menos 12/.test(m)) return 'É preciso ter pelo menos 12 anos para ter conta.';
    if (/já informada/.test(m)) return 'A data de nascimento já foi informada e não pode ser alterada.';
    if (/Failed to fetch|NetworkError|network/i.test(m)) return 'Sem conexão com o servidor. Verifique a internet.';
    return 'Algo deu errado. Tente de novo em instantes.';
  }

  // ------------------------------------------------------------------ fluxo: sem login
  function iniciarSemLogin() {
    aviso('erroIdade', ''); aviso('erroEmail', '');
    var p = lerPendente();
    if (p) { $('mes').value = String(p.mes); $('ano').value = String(p.ano); }
    mostrar('telaIdade');
  }

  $('formIdade').addEventListener('submit', function (ev) {
    ev.preventDefault();
    var mes = parseInt($('mes').value, 10), ano = parseInt($('ano').value, 10);
    if (!mes || !ano) { aviso('erroIdade', 'Escolha o mês e o ano.'); return; }
    if (idade(ano, mes) < IDADE_MINIMA) {
      apagarPendente();
      aviso('erroIdade', 'É preciso ter pelo menos 12 anos para criar uma conta. Você ainda pode jogar sem conta.');
      return;                                          // nenhum e-mail é pedido; nada é gravado
    }
    gravarPendente({ mes: mes, ano: ano });
    aviso('erroIdade', '');
    mostrar('telaEmail'); $('email').focus();
  });

  $('voltarIdade').addEventListener('click', function () { mostrar('telaIdade'); });

  $('formEmail').addEventListener('submit', function (ev) {
    ev.preventDefault();
    var email = String($('email').value || '').trim().toLowerCase();
    var botao = $('enviarLink');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { aviso('erroEmail', 'Confira o e-mail digitado.'); return; }
    if (!lerPendente()) { mostrar('telaIdade'); return; }
    ocupado(botao, true); aviso('erroEmail', '');
    sb.auth.signInWithOtp({ email: email, options: { emailRedirectTo: VOLTA_URL, shouldCreateUser: true } })
      .then(function (r) {
        ocupado(botao, false);
        if (r.error) { aviso('erroEmail', traduzirErro(r.error)); return; }
        $('emailEnviado').textContent = email;
        mostrar('telaEnviado');
      })
      .catch(function (e) { ocupado(botao, false); aviso('erroEmail', traduzirErro(e)); });
  });

  // ------------------------------------------------------------------ fluxo: logado
  var perfilAtual = null, carregando = false;

  function carregarConta() {
    if (carregando) return Promise.resolve();
    carregando = true;
    mostrar('telaCarregando');
    return sb.from('perfis').select('apelido, personagem, ano_nascimento, mes_nascimento').maybeSingle()
      .then(function (r) {
        if (r.error) throw r.error;
        if (!r.data) throw new Error('Perfil não encontrado.');
        perfilAtual = r.data;
        if (perfilAtual.ano_nascimento == null) return pedirConfirmacaoNascimento();
        return mostrarConta();
      })
      .catch(function (e) { mostrar('telaErro'); aviso('erroGeral', traduzirErro(e)); })
      .then(function () { carregando = false; });
  }

  function pedirConfirmacaoNascimento() {
    var p = lerPendente();
    aviso('erroConfirma', '');
    if (p) {
      $('confMes').value = String(p.mes); $('confAno').value = String(p.ano);
    }
    mostrar('telaConfirmaNasc');
  }

  $('formConfirma').addEventListener('submit', function (ev) {
    ev.preventDefault();
    var mes = parseInt($('confMes').value, 10), ano = parseInt($('confAno').value, 10);
    var botao = $('confirmarNasc');
    if (!mes || !ano) { aviso('erroConfirma', 'Escolha o mês e o ano.'); return; }
    if (idade(ano, mes) < IDADE_MINIMA) { aviso('erroConfirma', 'É preciso ter pelo menos 12 anos para ter conta.'); return; }
    ocupado(botao, true); aviso('erroConfirma', '');
    sb.rpc('definir_nascimento', { p_ano: ano, p_mes: mes })
      .then(function (r) {
        ocupado(botao, false);
        if (r.error) { aviso('erroConfirma', traduzirErro(r.error)); return; }
        apagarPendente();
        return carregarConta();
      })
      .catch(function (e) { ocupado(botao, false); aviso('erroConfirma', traduzirErro(e)); });
  });

  function nomesCatalogo() {
    return Promise.all([
      sb.from('pipas').select('id, nome'), sb.from('linhas').select('id, nome'), sb.from('cenarios').select('id, nome')
    ]).then(function (rs) {
      var m = { pipa: {}, linha: {}, cenario: {} };
      ['pipa', 'linha', 'cenario'].forEach(function (t, i) { (rs[i].data || []).forEach(function (x) { m[t][x.id] = x.nome; }); });
      return m;
    });
  }

  function mostrarConta() {
    var p = perfilAtual;
    return Promise.all([
      sb.from('moedas').select('jogo_id, saldo'),
      sb.from('inventario').select('tipo, item_id, origem, equipado').order('tipo'),
      nomesCatalogo(),
      sb.rpc('motivo_bloqueio_compra'),
      sb.auth.getUser()
    ]).then(function (rs) {
      var moedas = rs[0], inv = rs[1], nomes = rs[2], bloq = rs[3], usr = rs[4];
      if (moedas.error) throw moedas.error;
      if (inv.error) throw inv.error;

      $('contaEmail').textContent = (usr.data && usr.data.user && usr.data.user.email) || '';
      $('contaApelido').textContent = p.apelido;
      var PERSONAGENS = { timmy: 'Timinho', granny: 'Vó Zezé', mousey: 'Ratinho', vegas: 'Elvis' };
      $('contaPersonagem').textContent = PERSONAGENS[p.personagem] || p.personagem;
      $('contaNascimento').textContent = MESES[p.mes_nascimento - 1] + ' de ' + p.ano_nascimento;

      var saldoPipa = 0;
      (moedas.data || []).forEach(function (m) { if (m.jogo_id === 'pipa') saldoPipa = m.saldo; });
      $('contaSaldo').textContent = String(saldoPipa);

      var lista = $('contaItens'); lista.textContent = '';
      var rotulo = { pipa: 'Pipa', linha: 'Linha', cenario: 'Cenário' };
      (inv.data || []).forEach(function (it) {
        var li = document.createElement('li');
        li.textContent = rotulo[it.tipo] + ': ' + ((nomes[it.tipo] || {})[it.item_id] || it.item_id) +
                         (it.origem === 'gratis' ? ' (grátis)' : '');
        lista.appendChild(li);
      });
      $('contaQtdItens').textContent = String((inv.data || []).length);

      var motivo = bloq && !bloq.error ? bloq.data : null;
      $('contaCompras').textContent = motivo
        ? 'Bloqueadas: ' + motivo
        : 'A loja ainda não existe nesta fase de testes.';
      mostrar('telaConta');
    }).catch(function (e) { mostrar('telaErro'); aviso('erroGeral', traduzirErro(e)); });
  }

  $('sair').addEventListener('click', function () {
    sb.auth.signOut().then(function () { perfilAtual = null; iniciarSemLogin(); });
  });
  $('tentarDeNovo').addEventListener('click', function () { location.reload(); });

  // ------------------------------------------------------------------ início
  preencherSeletores($('mes'), $('ano'));
  preencherSeletores($('confMes'), $('confAno'));

  // Se a URL trouxer um erro do link (ex.: link expirado), avisa.
  var hash = new URLSearchParams(location.hash.replace(/^#/, ''));
  var erroLink = hash.get('error_description');

  sb.auth.getSession().then(function (r) {
    if (r.data && r.data.session) { carregarConta(); return; }
    iniciarSemLogin();
    if (erroLink) aviso('erroIdade', 'O link de acesso expirou ou já foi usado. Peça um novo.');
  });
  sb.auth.onAuthStateChange(function (evento, sessao) {
    if (evento === 'SIGNED_IN' && sessao && !perfilAtual) carregarConta();
  });

  // Exposto só para os testes automáticos do cálculo de idade.
  window.__bdrIdade = idade;
})();
