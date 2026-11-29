// Testes unitários de lib/util.js (limpeza, escape, telefone, validação, limite de tentativas, URL do site).
const { describe, test } = require('node:test');
const assert = require('node:assert/strict');
const { comEnv } = require('./support');
const u = require('../../lib/util');

describe('clean', () => {
  test('null e undefined viram string vazia', () => {
    assert.equal(u.clean(null), '');
    assert.equal(u.clean(undefined), '');
  });

  test('remove espaços nas pontas', () => {
    assert.equal(u.clean('  oi  '), 'oi');
  });

  test('aplica limite padrão de 200 caracteres', () => {
    assert.equal(u.clean('a'.repeat(250)).length, 200);
  });

  test('respeita o limite informado', () => {
    assert.equal(u.clean('abcdef', 3), 'abc');
  });

  test('limite zero devolve vazio', () => {
    assert.equal(u.clean('abc', 0), '');
  });

  test('corta depois do trim (espaços iniciais não consomem o limite)', () => {
    assert.equal(u.clean('   abc', 2), 'ab');
  });

  test('zero, false e números viram texto (0 não vira vazio)', () => {
    assert.equal(u.clean(0), '0');
    assert.equal(u.clean(false), 'false');
    assert.equal(u.clean(12345, 3), '123');
  });

  test('clean não deixa surrogate isolado', () => {
    const out = u.clean('a😀', 2);
    assert.equal(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])/.test(out), false, `resultado ${JSON.stringify(out)} tem surrogate isolado`);
  });
});

describe('esc', () => {
  test('escapa os cinco caracteres especiais HTML', () => {
    assert.equal(
      u.esc(`<a href="x">'&'</a>`),
      '&lt;a href=&quot;x&quot;&gt;&#39;&amp;&#39;&lt;/a&gt;',
    );
  });

  test('não escapa duas vezes e trata & primeiro', () => {
    assert.equal(u.esc('&lt;'), '&amp;lt;');
  });

  test('converte número para texto', () => {
    assert.equal(u.esc(42), '42');
  });

  test('null e undefined não viram o texto "null"/"undefined"', () => {
    assert.equal(u.esc(null), '');
    assert.equal(u.esc(undefined), '');
  });
});

describe('formatPhone', () => {
  test('celular com 11 dígitos', () => {
    assert.equal(u.formatPhone('11987654321'), '(11)98765-4321');
  });

  test('fixo com 10 dígitos', () => {
    assert.equal(u.formatPhone('1134567890'), '(11)3456-7890');
  });

  test('aceita máscara e prefixo +55', () => {
    assert.equal(u.formatPhone('+55 (11) 98765-4321'), '(11)98765-4321');
    assert.equal(u.formatPhone('551134567890'), '(11)3456-7890');
  });

  test('aceita número recebido como inteiro', () => {
    assert.equal(u.formatPhone(11987654321), '(11)98765-4321');
  });

  test('entradas inválidas devolvem string vazia', () => {
    for (const v of ['', null, undefined, 'abc', '123', '123456789', '123456789012', '1234567890123456', '5512']) {
      assert.equal(u.formatPhone(v), '', `entrada ${JSON.stringify(v)}`);
    }
  });
});

describe('listProblems', () => {
  test('um item', () => {
    assert.equal(u.listProblems(['nome']), 'Informe nome.');
  });

  test('dois itens usam "e"', () => {
    assert.equal(u.listProblems(['nome', 'email']), 'Informe nome e email.');
  });

  test('três itens: vírgula e "e" no último', () => {
    assert.equal(u.listProblems(['a', 'b', 'c']), 'Informe a, b e c.');
  });

  test('lista vazia não gera frase sem sentido', () => {
    assert.equal(u.listProblems([]), '');
  });
});

describe('EMAIL_RE', () => {
  test('aceita e-mails comuns', () => {
    assert.ok(u.EMAIL_RE.test('ana@exemplo.com.br'));
    assert.ok(u.EMAIL_RE.test('a.b+c@x.io'));
  });

  test('rejeita formatos inválidos, vazios e com espaço', () => {
    for (const v of ['', 'ana@', '@exemplo.com', 'ana exemplo@x.com', 'ana@exemplo', 'ana@@x.com', 'ana@x .com', 'ana@x.c om']) {
      assert.equal(u.EMAIL_RE.test(v), false, `entrada ${JSON.stringify(v)}`);
    }
  });
});

describe('UUID_RE', () => {
  test('aceita UUID em minúsculas e maiúsculas', () => {
    assert.ok(u.UUID_RE.test('11111111-1111-4111-8111-111111111111'));
    assert.ok(u.UUID_RE.test('ABCDEF01-2345-6789-ABCD-EF0123456789'));
  });

  test('rejeita tamanho errado, sem hífens, chaves e caracteres não hexadecimais', () => {
    for (const v of ['', '1111', '11111111111141118111111111111111', '{11111111-1111-4111-8111-111111111111}', '11111111-1111-4111-8111-11111111111g', '11111111-1111-4111-8111-1111111111111']) {
      assert.equal(u.UUID_RE.test(v), false, `entrada ${JSON.stringify(v)}`);
    }
  });
});

describe('rateLimiter', () => {
  test('permite até o máximo e bloqueia a partir dele', () => {
    const rl = u.rateLimiter(2, 60_000);
    const req = { ip: '10.0.0.1' };
    assert.equal(rl.blocked(req), false);
    rl.hit(req);
    assert.equal(rl.blocked(req), false);
    rl.hit(req);
    assert.equal(rl.blocked(req), true);
  });

  test('máximo zero bloqueia de imediato', () => {
    assert.equal(u.rateLimiter(0, 1000).blocked({ ip: '1.1.1.1' }), true);
  });

  test('contadores são independentes por IP', () => {
    const rl = u.rateLimiter(1, 60_000);
    rl.hit({ ip: 'a' });
    assert.equal(rl.blocked({ ip: 'a' }), true);
    assert.equal(rl.blocked({ ip: 'b' }), false);
  });

  test('eventos antigos saem da janela', (t) => {
    let agora = 1_000_000;
    t.mock.method(Date, 'now', () => agora);
    const rl = u.rateLimiter(1, 1000);
    const req = { ip: 'janela' };
    rl.hit(req);
    assert.equal(rl.blocked(req), true);
    agora += 1000;
    assert.equal(rl.blocked(req), false);
  });
});

describe('loginFailures', () => {
  test('bloqueia no 11º erro de login do mesmo IP (limite 10)', () => {
    const req = { ip: 'login-teste-ip' };
    for (let i = 0; i < 10; i++) {
      assert.equal(u.loginFailures.blocked(req), false, `tentativa ${i + 1}`);
      u.loginFailures.hit(req);
    }
    assert.equal(u.loginFailures.blocked(req), true);
  });
});

describe('siteUrl', () => {
  test('sem SITE_URL e sem PORT usa localhost:3000', () => {
    comEnv({ SITE_URL: undefined, PORT: undefined }, () => assert.equal(u.siteUrl(), 'http://localhost:3000'));
  });

  test('sem SITE_URL usa a PORT informada', () => {
    comEnv({ SITE_URL: undefined, PORT: '8080' }, () => assert.equal(u.siteUrl(), 'http://localhost:8080'));
  });

  test('SITE_URL tem prioridade sobre PORT e perde barras finais', () => {
    comEnv({ SITE_URL: 'https://adotapet.exemplo///', PORT: '8080' }, () => assert.equal(u.siteUrl(), 'https://adotapet.exemplo'));
  });

  test('remove espaços de SITE_URL', () => {
    comEnv({ SITE_URL: '   https://x.com  ' }, () => assert.equal(u.siteUrl(), 'https://x.com'));
  });

  test('SITE_URL só com espaços cai no padrão', () => {
    comEnv({ SITE_URL: '   ', PORT: undefined }, () => assert.equal(u.siteUrl(), 'http://localhost:3000'));
  });
});
